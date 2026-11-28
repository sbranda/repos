// "Entrar con GitHub": la vuelta desde GitHub y el canje del código por el token.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { json } from './fakeGitHub'

// El módulo recuerda si ya leyó la vuelta (una sola vez por carga): lo cargamos de nuevo en cada prueba.
async function load(env: Record<string, string> = { VITE_OAUTH_CLIENT_ID: 'cid', VITE_OAUTH_WORKER_URL: 'https://worker.example/' }) {
  vi.resetModules()
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v)
  return import('../oauth')
}

beforeEach(() => {
  vi.unstubAllEnvs()
  history.replaceState(null, '', '/repos/')
})

describe('entrar con GitHub', () => {
  it('sin configurar, el botón no aparece', async () => {
    const m = await load({ VITE_OAUTH_CLIENT_ID: '', VITE_OAUTH_WORKER_URL: '' })
    expect(m.oauthEnabled).toBe(false)
  })

  it('acepta la vuelta si coincide el código de seguridad, y lo borra de la dirección', async () => {
    const m = await load()
    expect(m.oauthEnabled).toBe(true)
    sessionStorage.setItem('repos:oauth-state', 'abc')
    sessionStorage.setItem('repos:oauth-remember', '0')
    history.replaceState(null, '', '/repos/?code=XYZ&state=abc')
    expect(m.takeOAuthReturn()).toEqual({ code: 'XYZ', remember: false, error: null })
    expect(location.search).toBe('')
    // Una sola vez.
    expect(m.takeOAuthReturn()).toBeNull()
  })

  it('rechaza una vuelta que no empezó en este navegador', async () => {
    const m = await load()
    sessionStorage.setItem('repos:oauth-state', 'abc')
    history.replaceState(null, '', '/repos/?code=XYZ&state=otro')
    expect(m.takeOAuthReturn()?.error).toMatch(/no se pudo verificar/)
  })

  it('avisa si cancelaste el permiso', async () => {
    const m = await load()
    history.replaceState(null, '', '/repos/?error=access_denied')
    expect(m.takeOAuthReturn()?.error).toBe('Cancelaste el permiso en GitHub.')
  })

  it('sin vuelta de GitHub no hace nada', async () => {
    const m = await load()
    expect(m.takeOAuthReturn()).toBeNull()
  })

  it('cambia el código por el token en el servidor chico', async () => {
    const m = await load()
    const fetchMock = vi.fn().mockResolvedValue(json({ access_token: 'gho_123' }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(m.exchangeCode('XYZ')).resolves.toBe('gho_123')
    expect(fetchMock).toHaveBeenCalledWith('https://worker.example', expect.objectContaining({ method: 'POST', body: '{"code":"XYZ"}' }))
  })

  it('explica por qué falla el canje', async () => {
    const m = await load()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ error: 'redirect_uri_mismatch' }, 400)))
    await expect(m.exchangeCode('x')).rejects.toThrow(/Redirect URI/)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ error: 'bad_verification_code' }, 400)))
    await expect(m.exchangeCode('x')).rejects.toThrow(/venció/)
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('x')))
    await expect(m.exchangeCode('x')).rejects.toThrow(/No se pudo hablar/)
  })
})
