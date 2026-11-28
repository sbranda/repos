// El cliente que habla con GitHub: que mande el token, junte todas las páginas
// y traduzca los errores a mensajes claros.

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GitHub, GitHubError } from '../github'
import { installFakeGitHub, json, makeRepo, type FakeGitHub } from './fakeGitHub'

let api: FakeGitHub
const gh = () => new GitHub('token-bueno')

beforeEach(() => {
  api = installFakeGitHub({ repos: [makeRepo({ name: 'uno' }), makeRepo({ name: 'dos' })] })
})

describe('cliente de GitHub', () => {
  it('manda el token en cada pedido', async () => {
    await gh().me()
    expect(api.calls[0].auth).toBe('Bearer token-bueno')
  })

  it('trae los repos de todas las páginas', async () => {
    const page2 = [makeRepo({ name: 'tres' })]
    api.on(({ path, url }) => {
      if (path !== '/user/repos') return
      if (url.searchParams.get('page') === '2') return json(page2)
      return json(api.repos, 200, { link: '<https://api.github.com/user/repos?page=2>; rel="next", <https://api.github.com/user/repos?page=2>; rel="last"' })
    })
    const repos = await gh().listRepos()
    expect(repos.map((r) => r.name)).toEqual(['uno', 'dos', 'tres'])
  })

  it('un token inválido da un mensaje claro', async () => {
    const err = await new GitHub('token-malo').me().catch((e) => e)
    expect(err).toBeInstanceOf(GitHubError)
    expect(err.status).toBe(401)
    expect(err.message).toBe('El token no es válido o venció.')
  })

  it('avisa cuando se llega al límite de pedidos', async () => {
    api.on(() => json({ message: 'API rate limit exceeded for user' }, 403))
    await expect(gh().me()).rejects.toThrow('Llegaste al límite de pedidos de GitHub')
  })

  it('sin internet dice "Sin conexión"', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const err = await gh().me().catch((e) => e)
    expect(err.status).toBe(0)
    expect(err.message).toMatch(/Sin conexión/)
  })

  it('muestra el detalle cuando GitHub no acepta un cambio', async () => {
    api.on(({ method }) => (method === 'PATCH' ? json({ message: 'Validation Failed', errors: [{ message: 'name already exists on this account' }] }, 422) : undefined))
    await expect(gh().updateRepo(api.repos[0], { name: 'dos' })).rejects.toThrow('GitHub no aceptó el cambio: Validation Failed: name already exists on this account')
  })

  it('guarda los cambios y las etiquetas, usando el nombre nuevo para las etiquetas', async () => {
    const updated = await gh().updateRepo(api.repos[0], { name: 'uno-nuevo', description: 'Hola', topics: ['web'] })
    expect(updated.name).toBe('uno-nuevo')
    expect(updated.topics).toEqual(['web'])
    const writes = api.writes()
    expect(writes.map((w) => `${w.method} ${w.path}`)).toEqual(['PATCH /repos/seba/uno', 'PUT /repos/seba/uno-nuevo/topics'])
    expect(writes[0].body).toEqual({ name: 'uno-nuevo', description: 'Hola' })
    expect(writes[1].body).toEqual({ names: ['web'] })
  })

  it('solo cambiar etiquetas no toca el resto del repo', async () => {
    await gh().updateRepo(api.repos[0], { topics: ['a', 'b'] })
    expect(api.writes().map((w) => w.method)).toEqual(['PUT'])
  })

  it('borrar una rama que ya no existe no es un error', async () => {
    api.on(({ method }) => (method === 'DELETE' ? json({ message: 'Reference does not exist' }, 422) : undefined))
    await expect(gh().deleteBranch(api.repos[0], 'feature/vieja')).resolves.toBeUndefined()
    expect(api.writes()[0].path).toBe('/repos/seba/uno/git/refs/heads/feature/vieja')
  })

  it('un repo sin Pages da null en vez de error', async () => {
    await expect(gh().getPages(api.repos[0])).resolves.toBeNull()
  })

  it('"Te esperan" junta los motivos de un mismo PR y saltea a los bots', async () => {
    const pr = { id: 1, number: 5, title: 'Arreglo', html_url: 'x', repository_url: 'https://api.github.com/repos/seba/uno', updated_at: '2026-01-01T00:00:00Z' }
    const bot = { ...pr, id: 2, number: 6, user: { login: 'dependabot[bot]', avatar_url: '', type: 'Bot' } }
    api.on(({ path, url }) => {
      if (path !== '/search/issues') return
      const q = url.searchParams.get('q') ?? ''
      if (q.includes('review-requested:seba')) return json({ total_count: 1, items: [pr] })
      if (q.includes('mentions:seba')) return json({ total_count: 1, items: [pr] })
      if (q.includes('comments:0')) return json({ total_count: 1, items: [bot] })
      return json({ total_count: 0, items: [] })
    })
    const { items, truncated } = await gh().searchPending(['seba'], 'seba')
    expect(truncated).toBe(false)
    expect(items).toHaveLength(1)
    expect(items[0].reasons).toEqual(['review', 'mention'])
  })
})
