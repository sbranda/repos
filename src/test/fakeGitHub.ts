// Una API de GitHub de mentira para las pruebas: responde como la real, pero todo en memoria
// y sin salir a internet. Guarda cada pedido para poder revisar qué mandó la app.

import { vi } from 'vitest'
import type { Repo, User } from '../github'

export interface Call {
  method: string
  path: string
  body: unknown
  auth: string | null
}

let nextId = 1000

/** Un repo con valores razonables; se pisan los campos que interesen en cada prueba. */
export function makeRepo(over: Partial<Repo> & { name: string }): Repo {
  const owner = over.owner?.login ?? 'seba'
  const id = over.id ?? nextId++
  return {
    id,
    full_name: `${owner}/${over.name}`,
    owner: { login: owner },
    html_url: `https://github.com/${owner}/${over.name}`,
    description: null,
    private: false,
    archived: false,
    fork: false,
    language: 'TypeScript',
    default_branch: 'main',
    pushed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    stargazers_count: 0,
    open_issues_count: 0,
    homepage: null,
    has_pages: false,
    topics: [],
    permissions: { admin: true, push: true },
    ...over,
  }
}

const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 3600 * 1000).toISOString()
export { daysAgo }

type Handler = (req: { method: string; path: string; url: URL; body: any }) => Response | Promise<Response> | undefined

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(status === 204 ? null : JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

export interface FakeGitHub {
  repos: Repo[]
  user: User
  calls: Call[]
  /** El token que la API acepta. Cualquier otro da 401. */
  token: string
  /** Agrega una respuesta especial para un pedido (gana sobre las de siempre). */
  on: (h: Handler) => void
  /** Pedidos que cambian algo (PATCH, PUT, POST, DELETE). */
  writes: () => Call[]
}

/**
 * Reemplaza fetch por la API de mentira. Lo que no conoce lo contesta como GitHub
 * cuando algo no existe (404), así la app sigue andando aunque una parte no se pruebe.
 */
export function installFakeGitHub(opts: { repos?: Repo[]; user?: Partial<User>; token?: string } = {}): FakeGitHub {
  const gh: FakeGitHub = {
    repos: opts.repos ?? [],
    user: { login: 'seba', name: 'Seba', avatar_url: 'https://avatars.example/seba.png', ...opts.user },
    calls: [],
    token: opts.token ?? 'token-bueno',
    on: (h) => extra.unshift(h),
    writes: () => gh.calls.filter((c) => c.method !== 'GET'),
  }
  const extra: Handler[] = []

  const base: Handler = ({ method, path, url, body }) => {
    if (method === 'GET' && path === '/user') return json(gh.user)
    if (method === 'GET' && path === '/user/repos') return json(gh.repos)
    if (method === 'GET' && path === '/user/orgs') return json([])
    if (method === 'GET' && path === '/search/issues') return json({ total_count: 0, items: [] })
    let m = path.match(/^\/repos\/([^/]+)\/([^/]+)(\/.*)?$/)
    if (m) {
      const full = `${m[1]}/${m[2]}`
      const rest = m[3] ?? ''
      const repo = gh.repos.find((r) => r.full_name === full)
      if (!repo) return json({ message: 'Not Found' }, 404)
      if (method === 'PATCH' && rest === '') {
        Object.assign(repo, body)
        if (body.name) repo.full_name = `${repo.owner.login}/${body.name}`
        return json(repo)
      }
      if (method === 'PUT' && rest === '/topics') {
        repo.topics = body.names
        return json({ names: body.names })
      }
      if (method === 'GET' && rest === '/actions/runs') return json({ total_count: 0, workflow_runs: [] })
      if (method === 'GET' && rest === '/dependabot/alerts') return json([])
      if (method === 'GET' && (rest === '/pulls' || rest === '/issues' || rest === '/branches' || rest === '/commits')) return json([])
    }
    void url
    return undefined
  }

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    const method = (init.method ?? 'GET').toUpperCase()
    const headers = new Headers(init.headers)
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined
    const auth = headers.get('authorization')
    const path = url.pathname
    gh.calls.push({ method, path: path + url.search, body, auth })
    if (url.host !== 'api.github.com') return json({ message: 'Not Found' }, 404)
    if (auth !== `Bearer ${gh.token}`) return json({ message: 'Bad credentials' }, 401)
    for (const h of [...extra, base]) {
      const res = await h({ method, path, url, body })
      if (res) return res
    }
    return json({ message: 'Not Found' }, 404)
  })
  vi.stubGlobal('fetch', fetchMock)
  return gh
}
