// Cliente mínimo para la API REST de GitHub. Todo corre en el navegador:
// el token nunca sale de tu computadora salvo hacia api.github.com.

const API = 'https://api.github.com'

export interface Repo {
  id: number
  name: string
  full_name: string
  owner: { login: string }
  html_url: string
  description: string | null
  private: boolean
  archived: boolean
  fork: boolean
  language: string | null
  default_branch: string
  pushed_at: string | null
  updated_at: string
  stargazers_count: number
  open_issues_count: number
  homepage: string | null
  has_pages: boolean
  /** Etiquetas (topics). GitHub las manda en la lista; puede faltar en respuestas viejas. */
  topics?: string[]
  /** Si es una plantilla: se puede usar para crear repos nuevos con sus archivos. */
  is_template?: boolean
  /** Qué podés hacer vos en el repo. Viene en la lista; puede faltar en la lista guardada vieja. */
  permissions?: { admin: boolean; push: boolean; pull?: boolean }
}

/** Commits por semana del último año (la semana empieza el domingo, en segundos Unix). */
export interface WeekActivity {
  week: number
  total: number
}

/** Visitas o clones de los últimos 14 días. */
export interface Traffic {
  count: number
  uniques: number
  days: { timestamp: string; count: number; uniques: number }[]
}

export interface User {
  login: string
  name: string | null
  avatar_url: string
}

export interface Branch {
  name: string
  protected: boolean
  commit?: { sha: string }
}

export interface Comparison {
  status: 'ahead' | 'behind' | 'identical' | 'diverged'
  ahead_by: number
  behind_by: number
  merge_base_commit: { commit: { committer: { date: string } | null } }
  commits: { commit: { committer: { date: string } | null } }[]
}

export interface PullRequest {
  number: number
  title: string
  html_url: string
  draft: boolean
  user: { login: string } | null
  head: { ref: string; sha?: string; repo?: { full_name: string } | null }
  merged_at?: string | null
  closed_at?: string | null
}

export interface Issue {
  number: number
  title: string
  html_url: string
  pull_request?: unknown
}

export interface WorkflowRun {
  id: number
  name: string | null
  html_url: string
  status: string | null
  conclusion: string | null
  head_branch: string | null
  created_at: string
}

export type Severity = 'critical' | 'high' | 'medium' | 'low'

export interface DependabotAlert {
  number: number
  state: string
  html_url: string
  created_at: string
  dependency: { package: { ecosystem: string; name: string }; manifest_path: string; scope: string | null }
  security_advisory: { ghsa_id: string; cve_id: string | null; summary: string; severity: Severity }
  security_vulnerability: {
    severity: Severity
    vulnerable_version_range: string
    first_patched_version: { identifier: string } | null
  }
}

export interface PagesSite {
  html_url: string | null
  status: 'built' | 'building' | 'errored' | null
  build_type: 'legacy' | 'workflow' | null
  source?: { branch: string; path: '/' | '/docs' } | null
  https_enforced?: boolean
}

export interface NewRepo {
  /** Dónde se crea: tu usuario o una organización. */
  owner: string
  /** true si owner es tu cuenta personal. */
  personal: boolean
  /** Repo plantilla (ej. "sbranda/base"), o '' para empezar de cero. Con plantilla no se usan README ni .gitignore. */
  template: string
  name: string
  description: string
  private: boolean
  /** Crea el primer commit con un README. */
  auto_init: boolean
  /** Plantilla de .gitignore de GitHub (ej. "Node"), o '' para ninguna. */
  gitignore_template: string
  /** Clave de licencia de GitHub (ej. "mit"), o '' para ninguna. */
  license_template: string
}

/** Desde dónde publica GitHub Pages: una rama (y carpeta) o un workflow de GitHub Actions. */
export type PagesSource = { type: 'workflow' } | { type: 'branch'; branch: string; path: '/' | '/docs' }

export interface Commit {
  sha: string
  html_url: string
  commit: { message: string; author: { name: string; date: string } | null }
  author: { login: string; avatar_url: string } | null
}

export interface SearchItem {
  id: number
  number: number
  title: string
  html_url: string
  repository_url: string
  updated_at: string
  created_at?: string
  draft?: boolean
  user?: { login: string; avatar_url: string; type?: string } | null
  labels?: { name: string; color: string }[]
  comments?: number
  /** Presente solo en los PRs. */
  pull_request?: unknown
}

/** Por qué algo está en "Te esperan". */
export type PendingReason = 'review' | 'assigned' | 'mention' | 'unanswered'

export interface PendingItem extends SearchItem {
  reasons: PendingReason[]
}

export interface SearchResult {
  total_count: number
  items: SearchItem[]
}

export interface RepoChanges {
  name?: string
  description?: string
  homepage?: string
  private?: boolean
  archived?: boolean
  /** Se guardan aparte (PUT /topics), pero se editan junto con lo demás. */
  topics?: string[]
}

export class GitHubError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export class GitHub {
  private token: string

  constructor(token: string) {
    this.token = token
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<{ data: T; res: Response }> {
    let res: Response
    try {
      res = await fetch(path.startsWith('http') ? path : API + path, {
        ...init,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${this.token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...init.headers,
        },
      })
    } catch {
      // fetch solo falla así cuando no hay red o GitHub no responde.
      throw new GitHubError(0, 'Sin conexión: no se pudo hablar con GitHub.')
    }
    if (!res.ok) {
      let message = res.statusText
      try {
        const body = await res.json()
        message = body.message ?? message
        if (Array.isArray(body.errors) && body.errors.length) {
          message += ': ' + body.errors.map((e: { message?: string; code?: string }) => e.message ?? e.code).join(', ')
        }
      } catch {
        /* sin cuerpo JSON */
      }
      throw new GitHubError(res.status, traducirError(res.status, message))
    }
    const isJson = (res.headers.get('content-type') ?? '').includes('json')
    const data = res.status === 204 ? (undefined as T) : ((isJson ? await res.json() : await res.text()) as T)
    return { data, res }
  }

  /** Recorre todas las páginas siguiendo el encabezado Link. */
  private async paginate<T>(path: string): Promise<T[]> {
    const out: T[] = []
    let next: string | null = path
    while (next) {
      const { data, res }: { data: T[]; res: Response } = await this.request<T[]>(next)
      out.push(...data)
      next = parseNext(res.headers.get('link'))
    }
    return out
  }

  me() {
    return this.request<User>('/user').then((r) => r.data)
  }

  /** Tus repos y los de las organizaciones de las que sos miembro (los que el token deja ver). */
  listRepos() {
    return this.paginate<Repo>('/user/repos?per_page=100&affiliation=owner,organization_member&sort=pushed')
  }

  listBranches(repo: Repo) {
    return this.paginate<Branch>(`/repos/${repo.full_name}/branches?per_page=100`)
  }

  listPulls(repo: Repo) {
    return this.paginate<PullRequest>(`/repos/${repo.full_name}/pulls?state=open&per_page=100`)
  }

  /** PRs cerrados, los más recientes primero (hasta 300: alcanza para reconocer ramas mergeadas). */
  async listClosedPulls(repo: Repo): Promise<PullRequest[]> {
    let next: string | null = `/repos/${repo.full_name}/pulls?state=closed&sort=updated&direction=desc&per_page=100`
    const out: PullRequest[] = []
    while (next && out.length < 300) {
      const { data, res }: { data: PullRequest[]; res: Response } = await this.request<PullRequest[]>(next)
      out.push(...data)
      next = parseNext(res.headers.get('link'))
    }
    return out
  }

  /** Qué commits tiene `head` que no estén en `base`. */
  async compare(repo: Repo, base: string, head: string): Promise<Comparison> {
    const { data } = await this.request<Comparison>(
      `/repos/${repo.full_name}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}?per_page=1`,
    )
    return data
  }

  async deleteBranch(repo: Repo, branch: string): Promise<void> {
    const ref = branch.split('/').map(encodeURIComponent).join('/')
    try {
      await this.request<void>(`/repos/${repo.full_name}/git/refs/heads/${ref}`, { method: 'DELETE' })
    } catch (err) {
      // Si ya no existe, el resultado es el mismo que queríamos.
      if (err instanceof GitHubError && err.status === 422 && /does not exist/i.test(err.message)) return
      if (err instanceof GitHubError && (err.status === 403 || err.status === 404)) {
        throw new GitHubError(err.status, 'GitHub no dejó borrar la rama. Revisá que el token tenga el permiso "Contents: Read and write".')
      }
      throw err
    }
  }

  async listIssues(repo: Repo) {
    // La API de issues también devuelve PRs; los filtramos.
    const all = await this.paginate<Issue>(`/repos/${repo.full_name}/issues?state=open&per_page=100`)
    return all.filter((i) => !i.pull_request)
  }

  async latestRun(repo: Repo): Promise<WorkflowRun | null> {
    const branch = encodeURIComponent(repo.default_branch)
    const { data } = await this.request<{ workflow_runs: WorkflowRun[] }>(
      `/repos/${repo.full_name}/actions/runs?per_page=1&branch=${branch}`,
    )
    return data.workflow_runs[0] ?? null
  }

  /** Alertas de Dependabot abiertas del repo (necesita el permiso "Dependabot alerts: Read-only"). */
  async dependabotAlerts(repo: Repo): Promise<DependabotAlert[]> {
    return this.paginate<DependabotAlert>(`/repos/${repo.full_name}/dependabot/alerts?state=open&per_page=100`)
  }

  /** Sitio de GitHub Pages del repo, o null si no tiene Pages activado. */
  async getPages(repo: Repo): Promise<PagesSite | null> {
    try {
      return (await this.request<PagesSite>(`/repos/${repo.full_name}/pages`)).data
    } catch (err) {
      if (err instanceof GitHubError && err.status === 404) return null
      throw pagesHint(err)
    }
  }

  async enablePages(repo: Repo, source: PagesSource): Promise<PagesSite> {
    try {
      const { data } = await this.request<PagesSite>(`/repos/${repo.full_name}/pages`, {
        method: 'POST',
        body: JSON.stringify(pagesBody(source)),
      })
      return data
    } catch (err) {
      throw pagesHint(err)
    }
  }

  async updatePagesSource(repo: Repo, source: PagesSource): Promise<void> {
    try {
      await this.request<void>(`/repos/${repo.full_name}/pages`, {
        method: 'PUT',
        body: JSON.stringify(pagesBody(source)),
      })
    } catch (err) {
      throw pagesHint(err)
    }
  }

  async disablePages(repo: Repo): Promise<void> {
    try {
      await this.request<void>(`/repos/${repo.full_name}/pages`, { method: 'DELETE' })
    } catch (err) {
      throw pagesHint(err)
    }
  }

  /** README del repo ya convertido a HTML por GitHub, o null si no tiene. */
  async getReadmeHtml(repo: Repo): Promise<string | null> {
    try {
      const { data } = await this.request<string>(`/repos/${repo.full_name}/readme`, {
        headers: { Accept: 'application/vnd.github.html+json' },
      })
      return data
    } catch (err) {
      if (err instanceof GitHubError && err.status === 404) return null
      throw contentsHint(err)
    }
  }

  async listCommits(repo: Repo, perPage = 8): Promise<Commit[]> {
    try {
      const branch = encodeURIComponent(repo.default_branch)
      const { data } = await this.request<Commit[]>(`/repos/${repo.full_name}/commits?sha=${branch}&per_page=${perPage}`)
      return data
    } catch (err) {
      // Un repo vacío responde 409: lo tratamos como "sin commits".
      if (err instanceof GitHubError && err.status === 409) return []
      throw contentsHint(err)
    }
  }

  /** Bytes de código por lenguaje. */
  async languages(repo: Repo): Promise<Record<string, number>> {
    return (await this.request<Record<string, number>>(`/repos/${repo.full_name}/languages`)).data
  }

  /**
   * Commits por semana de las últimas 52 semanas. GitHub lo calcula aparte: la primera vez
   * responde 202 ("lo estoy calculando") y hay que volver a pedirlo en unos segundos.
   */
  async commitActivity(repo: Repo): Promise<WeekActivity[] | 'computing'> {
    for (let i = 0; i < 4; i++) {
      let r: { data: WeekActivity[] | Record<string, never>; res: Response }
      try {
        r = await this.request<WeekActivity[]>(`/repos/${repo.full_name}/stats/commit_activity`)
      } catch (err) {
        throw contentsHint(err)
      }
      if (r.res.status === 204) return []
      if (r.res.status !== 202 && Array.isArray(r.data)) return r.data.map((w) => ({ week: w.week, total: w.total }))
      await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)))
    }
    return 'computing'
  }

  /**
   * Visitas (o clones) de los últimos 14 días, día por día. GitHub solo se las muestra a
   * quien puede escribir en el repo; con token personal hace falta "Administration: Read-only".
   */
  async traffic(repo: Repo, kind: 'views' | 'clones'): Promise<Traffic> {
    try {
      const { data } = await this.request<{ count: number; uniques: number } & Record<string, Traffic['days']>>(
        `/repos/${repo.full_name}/traffic/${kind}?per=day`,
      )
      return { count: data.count, uniques: data.uniques, days: data[kind] ?? [] }
    } catch (err) {
      if (err instanceof GitHubError && (err.status === 403 || err.status === 404)) {
        throw new GitHubError(err.status, 'traffic-forbidden')
      }
      throw err
    }
  }

  /** PRs o issues abiertos en todos los repos de esas cuentas (búsqueda de GitHub). */
  async searchOpen(owners: string[], kind: 'pr' | 'issue', perPage = 8): Promise<SearchResult> {
    const q = encodeURIComponent(`is:open is:${kind} ${ownersQuery(owners)} archived:false`)
    const { data } = await this.request<SearchResult>(`/search/issues?q=${q}&sort=updated&order=desc&per_page=${perPage}`)
    return data
  }

  /**
   * Todos los PRs o issues abiertos de tus repos (hasta `max`). La búsqueda de GitHub
   * devuelve de a 100 y como mucho 1000 resultados.
   */
  async searchAllOpen(owners: string[], kind: 'pr' | 'issue', max = 300): Promise<SearchResult> {
    return this.searchIssues(`is:open is:${kind} ${ownersQuery(owners)} archived:false`, max)
  }

  /**
   * Lo que te espera a vos en los repos de esas cuentas: PRs donde te pidieron revisión,
   * cosas asignadas, menciones y lo que abrió otra persona y nadie contestó todavía.
   * Un mismo PR o issue puede aparecer por varios motivos: se junta en uno solo.
   */
  async searchPending(owners: string[], login: string, max = 200): Promise<{ items: PendingItem[]; truncated: boolean }> {
    const base = `is:open ${ownersQuery(owners)} archived:false`
    const queries: Record<PendingReason, string> = {
      review: `${base} is:pr review-requested:${login}`,
      assigned: `${base} assignee:${login}`,
      mention: `${base} mentions:${login}`,
      unanswered: `${base} -author:${login} comments:0`,
    }
    const reasons = Object.keys(queries) as PendingReason[]
    const results = await Promise.all(reasons.map((r) => this.searchIssues(queries[r], max)))
    const byId = new Map<number, PendingItem>()
    let truncated = false
    results.forEach((res, i) => {
      const reason = reasons[i]
      if (res.total_count > res.items.length) truncated = true
      for (const item of res.items) {
        // Los PRs de bots (Dependabot y compañía) no esperan respuesta: ya están en Seguridad.
        if (reason === 'unanswered' && item.user?.type === 'Bot') continue
        const prev = byId.get(item.id)
        if (prev) prev.reasons.push(reason)
        else byId.set(item.id, { ...item, reasons: [reason] })
      }
    })
    return { items: [...byId.values()], truncated }
  }

  /** PRs o issues que abrió otra persona en esas cuentas desde `since` (ISO). */
  async searchCreatedSince(owners: string[], kind: 'pr' | 'issue', login: string, since: string, max = 50): Promise<SearchResult> {
    // La búsqueda acepta fecha y hora sin milisegundos: 2026-11-28T21:03:00Z.
    const at = since.replace(/\.\d+Z$/, 'Z')
    return this.searchIssues(`is:${kind} ${ownersQuery(owners)} archived:false -author:${login} created:>=${at}`, max)
  }

  private async searchIssues(query: string, max: number): Promise<SearchResult> {
    let next: string | null = `/search/issues?q=${encodeURIComponent(query)}&sort=updated&order=desc&per_page=100`
    const items: SearchItem[] = []
    let total = 0
    while (next && items.length < max) {
      const { data, res }: { data: SearchResult; res: Response } = await this.request<SearchResult>(next)
      total = data.total_count
      items.push(...data.items)
      next = parseNext(res.headers.get('link'))
    }
    return { total_count: total, items: items.slice(0, max) }
  }

  async updateRepo(repo: Repo, changes: RepoChanges): Promise<Repo> {
    const { topics, ...rest } = changes
    let updated = repo
    if (Object.keys(rest).length) {
      updated = (await this.request<Repo>(`/repos/${repo.full_name}`, { method: 'PATCH', body: JSON.stringify(rest) })).data
    }
    if (topics) {
      // Va después del PATCH porque si cambió el nombre, la dirección del repo también cambió.
      const { data } = await this.request<{ names: string[] }>(`/repos/${updated.full_name}/topics`, {
        method: 'PUT',
        body: JSON.stringify({ names: topics }),
      })
      updated = { ...updated, topics: data.names }
    }
    return updated
  }

  async createRepo(repo: NewRepo): Promise<Repo> {
    const where = repo.personal ? 'tu cuenta' : `la organización ${repo.owner}`
    try {
      if (repo.template) {
        // Copia los archivos de la plantilla. GitHub arma el repo y los archivos llegan unos segundos después.
        const { data } = await this.request<Repo>(`/repos/${repo.template}/generate`, {
          method: 'POST',
          body: JSON.stringify({
            owner: repo.owner,
            name: repo.name,
            description: repo.description || undefined,
            private: repo.private,
            include_all_branches: false,
          }),
        })
        return data
      }
      const body: Record<string, unknown> = {
        name: repo.name,
        description: repo.description || undefined,
        private: repo.private,
        auto_init: repo.auto_init,
      }
      if (repo.gitignore_template) body.gitignore_template = repo.gitignore_template
      if (repo.license_template) body.license_template = repo.license_template
      const path = repo.personal ? '/user/repos' : `/orgs/${encodeURIComponent(repo.owner)}/repos`
      const { data } = await this.request<Repo>(path, { method: 'POST', body: JSON.stringify(body) })
      return data
    } catch (err) {
      if (err instanceof GitHubError && err.status === 422 && /already exists|name already/i.test(err.message)) {
        throw new GitHubError(422, `Ya hay un repo llamado "${repo.name}" en ${where}.`)
      }
      if (err instanceof GitHubError && (err.status === 403 || err.status === 404)) {
        throw new GitHubError(
          err.status,
          repo.personal
            ? 'GitHub no dejó crear el repo. Si usás token personal, revisá que tenga "All repositories" y el permiso "Administration: Read and write".'
            : `GitHub no dejó crear el repo en ${repo.owner}. Puede ser que la organización no deje crear repos a sus miembros, que no haya aprobado la app "Mis repos" (si entraste con GitHub) o que el token no sea de esa organización.`,
        )
      }
      throw err
    }
  }

  /** Organizaciones donde estás. Si GitHub no deja verlas, devuelve lista vacía: también salen de tus repos. */
  async listOrgs(): Promise<string[]> {
    try {
      const orgs = await this.paginate<{ login: string }>('/user/orgs?per_page=100')
      return orgs.map((o) => o.login)
    } catch {
      return []
    }
  }

  /** Agrega un archivo LICENSE con la licencia elegida. Sirve para repos creados desde una plantilla. */
  async addLicense(repo: Repo, key: string, holder: string): Promise<void> {
    const { data: lic } = await this.request<{ body: string }>(`/licenses/${encodeURIComponent(key)}`)
    const text = lic.body
      .replace(/\[year\]|\[yyyy\]/g, String(new Date().getFullYear()))
      .replace(/\[fullname\]|\[name of copyright owner\]/g, holder)
    const bytes = new TextEncoder().encode(text)
    let bin = ''
    for (const b of bytes) bin += String.fromCharCode(b)
    try {
      await this.request(`/repos/${repo.full_name}/contents/LICENSE`, {
        method: 'PUT',
        body: JSON.stringify({ message: 'Agregar licencia', content: btoa(bin) }),
      })
    } catch (err) {
      if (err instanceof GitHubError && err.status === 422 && /sha/i.test(err.message)) {
        throw new GitHubError(422, 'La plantilla ya trae un archivo LICENSE, así que quedó el de la plantilla.')
      }
      if (err instanceof GitHubError && err.status === 403) {
        throw new GitHubError(403, 'GitHub no dejó agregar la licencia. Si usás token personal, necesita "Contents: Read and write".')
      }
      throw err
    }
  }
}

function pagesBody(source: PagesSource) {
  return source.type === 'workflow'
    ? { build_type: 'workflow' }
    : { build_type: 'legacy', source: { branch: source.branch, path: source.path } }
}

/** Los errores de permisos en Pages suelen ser por el token: lo aclaramos. */
function contentsHint(err: unknown): unknown {
  if (err instanceof GitHubError && err.status === 403) {
    return new GitHubError(403, 'GitHub no dejó leer el contenido. Revisá que el token tenga el permiso "Contents: Read-only".')
  }
  return err
}

function pagesHint(err: unknown): unknown {
  if (err instanceof GitHubError && (err.status === 403 || err.status === 404)) {
    return new GitHubError(
      err.status,
      'GitHub no dejó manejar Pages en este repo. Revisá que el token tenga el permiso "Pages: Read and write".',
    )
  }
  return err
}

function parseNext(link: string | null): string | null {
  if (!link) return null
  for (const part of link.split(',')) {
    const m = part.match(/<([^>]+)>;\s*rel="next"/)
    if (m) return m[1]
  }
  return null
}

function traducirError(status: number, message: string): string {
  if (status === 401) return 'El token no es válido o venció.'
  if (status === 403 && /rate limit/i.test(message)) return 'Llegaste al límite de pedidos de GitHub. Probá en unos minutos.'
  if (status === 403 || status === 404)
    return `GitHub rechazó el pedido (${message}). Revisá que el token tenga permiso de "Administration" y acceso a este repo.`
  if (status === 422) return `GitHub no aceptó el cambio: ${message}`
  return `Error ${status}: ${message}`
}

/** "user:a user:b": la búsqueda de GitHub toma varias cuentas como "cualquiera de estas". */
function ownersQuery(owners: string[]): string {
  return owners.map((o) => `user:${o}`).join(' ')
}
