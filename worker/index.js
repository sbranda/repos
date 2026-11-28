// Servidor chico para "Entrar con GitHub" en Mis repos (Cloudflare Worker, plan gratis).
//
// Hace una sola cosa: recibe el `code` que GitHub le da a la app y lo cambia por un
// token usando el client secret. El secret vive acá (como Secret de Cloudflare) y
// nunca llega al navegador. No guarda nada ni registra tokens.
//
// Variables del Worker (Settings → Variables and Secrets):
//   GITHUB_CLIENT_ID      Client ID de la OAuth App (texto)
//   GITHUB_CLIENT_SECRET  Client secret de la OAuth App (tipo Secret)
//   ALLOWED_ORIGINS       Opcional. Desde qué sitios se acepta, separados por coma.
//                         Por defecto: https://sbranda.github.io

export default {
  async fetch(request, env) {
    const allowed = (env.ALLOWED_ORIGINS || 'https://sbranda.github.io')
      .split(',')
      .map((s) => s.trim().replace(/\/+$/, ''))
      .filter(Boolean)
    const origin = request.headers.get('Origin')
    // trim: al pegar en el panel a veces se cuela un espacio o un salto de línea.
    const clientId = (env.GITHUB_CLIENT_ID || '').trim()
    const clientSecret = (env.GITHUB_CLIENT_SECRET || '').trim()
    const configured = Boolean(clientId && clientSecret)

    // Abrirlo en el navegador sirve para chequear que está andando.
    if (request.method === 'GET' && !origin) {
      return new Response(
        configured
          ? 'Servidor de ingreso de Mis repos: funcionando.'
          : 'Servidor de ingreso de Mis repos: falta cargar GITHUB_CLIENT_ID y GITHUB_CLIENT_SECRET.',
        { headers: { 'Content-Type': 'text/plain; charset=utf-8' } },
      )
    }

    if (!origin || !allowed.includes(origin)) return json({ error: 'origin_not_allowed' }, 403)
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, cors)
    if (!configured) return json({ error: 'not_configured' }, 500, cors)

    let code
    try {
      code = (await request.json()).code
    } catch {
      /* cuerpo inválido */
    }
    if (typeof code !== 'string' || !/^[\w-]{1,100}$/.test(code)) return json({ error: 'bad_request' }, 400, cors)

    let data = {}
    try {
      const res = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'mis-repos-login' },
        body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code }),
      })
      data = await res.json()
    } catch {
      return json({ error: 'github_unreachable' }, 502, cors)
    }
    if (!data.access_token) return json({ error: data.error || 'exchange_failed' }, 400, cors)
    return json({ access_token: data.access_token, scope: data.scope || '' }, 200, cors)
  },
}

function json(body, status, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
  })
}
