// "Entrar con GitHub" (OAuth App, flujo web).
//
// 1. El botón manda a github.com/login/oauth/authorize con un `state` al azar.
// 2. GitHub vuelve a esta misma página con ?code=…&state=….
// 3. La app le pasa el `code` a un servidor chico (worker/index.js, en Cloudflare) que
//    lo cambia por un token usando el client secret, que nunca llega al navegador.
// 4. Desde ahí el token se usa igual que uno pegado a mano.
//
// Si no se configuró (VITE_OAUTH_CLIENT_ID y VITE_OAUTH_WORKER_URL al compilar),
// el botón no aparece y se entra solo con token.

export const OAUTH_CLIENT_ID = (import.meta.env.VITE_OAUTH_CLIENT_ID ?? '').trim()
export const OAUTH_WORKER_URL = (import.meta.env.VITE_OAUTH_WORKER_URL ?? '').trim().replace(/\/+$/, '')
export const oauthEnabled = Boolean(OAUTH_CLIENT_ID && OAUTH_WORKER_URL)

// Lo mismo que un token classic con repo + security_events: repos privados, archivar,
// Pages, Dependabot y repos de organizaciones.
const SCOPES = 'repo security_events'
const STATE_KEY = 'repos:oauth-state'
const REMEMBER_KEY = 'repos:oauth-remember'

/** La dirección de la app (https://sbranda.github.io/repos/): GitHub vuelve acá. */
function appUrl() {
  return new URL(import.meta.env.BASE_URL, location.origin).href
}

export function startOAuth(remember: boolean) {
  const state = crypto.randomUUID()
  try {
    sessionStorage.setItem(STATE_KEY, state)
    sessionStorage.setItem(REMEMBER_KEY, remember ? '1' : '0')
  } catch {
    /* modo privado estricto: igual intentamos */
  }
  const url = new URL('https://github.com/login/oauth/authorize')
  url.searchParams.set('client_id', OAUTH_CLIENT_ID)
  url.searchParams.set('redirect_uri', appUrl())
  url.searchParams.set('scope', SCOPES)
  url.searchParams.set('state', state)
  url.searchParams.set('allow_signup', 'true')
  location.assign(url.href)
}

export interface OAuthReturn {
  code: string | null
  error: string | null
  remember: boolean
}

let taken = false

/**
 * Si volvemos de GitHub, devuelve el code una sola vez (se limpia de la URL para que
 * no quede en el historial ni se use dos veces, ni siquiera con StrictMode). Si no, null.
 */
export function takeOAuthReturn(): OAuthReturn | null {
  if (taken) return null
  taken = true
  const params = new URLSearchParams(location.search)
  const code = params.get('code')
  const ghError = params.get('error')
  const state = params.get('state')
  if (!code && !ghError) return null

  let expected: string | null = null
  let remember = true
  try {
    expected = sessionStorage.getItem(STATE_KEY)
    remember = sessionStorage.getItem(REMEMBER_KEY) !== '0'
    sessionStorage.removeItem(STATE_KEY)
    sessionStorage.removeItem(REMEMBER_KEY)
  } catch {
    /* ignorar */
  }
  for (const k of ['code', 'state', 'error', 'error_description', 'error_uri']) params.delete(k)
  const rest = params.toString()
  history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash)

  if (ghError) {
    return {
      code: null,
      remember,
      error: ghError === 'access_denied' ? 'Cancelaste el permiso en GitHub.' : 'GitHub no dejó entrar. Probá de nuevo.',
    }
  }
  if (!expected || state !== expected) {
    return { code: null, remember, error: 'El ingreso no se pudo verificar. Probá de nuevo desde este navegador.' }
  }
  return { code, remember, error: null }
}

/** Cambia el code por un token a través del servidor chico. */
export async function exchangeCode(code: string): Promise<string> {
  let res: Response
  try {
    res = await fetch(OAUTH_WORKER_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    })
  } catch {
    throw new Error('No se pudo hablar con el servidor de ingreso. Probá de nuevo o entrá con un token.')
  }
  const data = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string }
  if (!res.ok || !data.access_token) {
    if (data.error === 'bad_verification_code') throw new Error('El ingreso venció. Tocá "Entrar con GitHub" de nuevo.')
    if (data.error === 'not_configured') throw new Error('El servidor de ingreso todavía no está configurado. Por ahora entrá con un token.')
    const hints: Record<string, string> = {
      incorrect_client_credentials: 'el client secret o el Client ID cargados en Cloudflare no coinciden con la OAuth App',
      redirect_uri_mismatch: 'la Redirect URI de la OAuth App no es https://sbranda.github.io/repos/',
      origin_not_allowed: 'el servidor no acepta pedidos desde este sitio (revisá ALLOWED_ORIGINS en Cloudflare)',
      github_unreachable: 'el servidor no pudo hablar con GitHub',
    }
    const code = data.error ?? `HTTP ${res.status}`
    const why = hints[code] ? `: ${hints[code]}` : ''
    throw new Error(`GitHub no dejó completar el ingreso${why}. Probá de nuevo o entrá con un token. (código: ${code})`)
  }
  return data.access_token
}
