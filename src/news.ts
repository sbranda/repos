// Novedades desde tu última visita: PRs e issues nuevos que abrió otra persona, GitHub Actions
// que falló y alertas de seguridad nuevas. La última visita (cuándo marcaste todo como visto)
// se guarda en este navegador, aparte para cada cuenta de GitHub.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GitHubError, type GitHub, type Repo, type SearchItem, type Severity } from './github'
import type { CiMap } from './ci'
import { storage } from './util'

export type NewsKind = 'ci' | 'alert' | 'pr' | 'issue'

export interface NewsItem {
  /** Identifica la novedad para poder ocultarla sola. */
  key: string
  kind: NewsKind
  title: string
  url: string
  repoName: string
  repoId?: number
  at: string
  author?: { login: string; avatar_url: string } | null
  severity?: Severity
  draft?: boolean
}

interface Seen {
  /** Desde cuándo se buscan novedades (ms). */
  at: number
  /** Novedades ocultadas una por una después de `at`. */
  hidden: string[]
  /** true la primera vez: todavía no marcaste nada como visto. */
  first?: boolean
}

type Part<T> = { state: 'loading' } | { state: 'ok'; items: T[] } | { state: 'error'; message: string }
export type AlertsState = Part<NewsItem> | { state: 'forbidden' }

const DAY = 24 * 3600 * 1000
/** La primera vez se muestran los últimos 7 días, para que no arranque vacío. */
const FIRST_WINDOW = 7 * DAY
/** Nunca se mira más atrás que esto (si hace mucho que no entrás). */
const MAX_WINDOW = 30 * DAY
/** Las alertas se piden repo por repo: no más de una vez cada 10 minutos. */
const ALERTS_EVERY = 10 * 60 * 1000
const PARALLEL = 4

const key = (login: string) => `repos:seen:${login.toLowerCase()}`

function loadSeen(login: string): Seen {
  try {
    const raw = JSON.parse(storage.get(key(login)) ?? 'null')
    if (raw && typeof raw.at === 'number') return { at: raw.at, hidden: Array.isArray(raw.hidden) ? raw.hidden : [], first: !!raw.first }
  } catch {
    /* lo tratamos como primera vez */
  }
  const seen = { at: Date.now() - FIRST_WINDOW, hidden: [], first: true }
  storage.set(key(login), JSON.stringify(seen), true)
  return seen
}

function saveSeen(login: string, seen: Seen) {
  storage.set(key(login), JSON.stringify(seen), true)
}

function fromSearch(kind: 'pr' | 'issue', ids: Map<string, number>) {
  return (i: SearchItem): NewsItem => {
    const repoName = i.repository_url.split('/').slice(-2).join('/')
    return {
      key: `${kind}:${i.id}`,
      kind,
      title: i.title,
      url: i.html_url,
      repoName,
      repoId: ids.get(repoName.toLowerCase()),
      at: i.created_at ?? i.updated_at,
      author: i.user ?? null,
      draft: i.draft,
    }
  }
}

export interface News {
  items: NewsItem[]
  /** Desde cuándo se cuentan las novedades. */
  since: number
  first: boolean
  loading: boolean
  /** Errores de PRs/issues (la búsqueda de GitHub). */
  error: string | null
  alerts: AlertsState
  refresh: () => void
  markAllSeen: () => void
  hide: (key: string) => void
}

export function useNews(
  gh: GitHub | null,
  login: string | null,
  owners: string[],
  repos: Repo[],
  ci: CiMap,
  online: boolean,
  version: number | null,
): News {
  const [seen, setSeen] = useState<Seen | null>(() => (login ? loadSeen(login) : null))
  useEffect(() => setSeen(login ? loadSeen(login) : null), [login])

  const since = seen ? Math.max(seen.at, Date.now() - MAX_WINDOW) : Date.now()
  const sinceIso = new Date(since).toISOString()

  const ids = useMemo(() => new Map(repos.map((r) => [r.full_name.toLowerCase(), r.id])), [repos])
  const ownersKey = owners.join(',')

  // PRs e issues nuevos (búsqueda de GitHub: 2 pedidos).
  const [search, setSearch] = useState<Part<NewsItem>>({ state: 'loading' })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!gh || !login || !owners.length || !online) return
    let cancelled = false
    setSearch((s) => (s.state === 'ok' ? s : { state: 'loading' }))
    Promise.all([
      gh.searchCreatedSince(owners, 'pr', login, sinceIso),
      gh.searchCreatedSince(owners, 'issue', login, sinceIso),
    ]).then(
      ([prs, issues]) => {
        if (cancelled) return
        setSearch({ state: 'ok', items: [...prs.items.map(fromSearch('pr', ids)), ...issues.items.map(fromSearch('issue', ids))] })
      },
      (err) => {
        if (!cancelled) setSearch({ state: 'error', message: err instanceof Error ? err.message : String(err) })
      },
    )
    return () => {
      cancelled = true
    }
    // ids cambia con cada edición de un repo: no hace falta volver a buscar por eso.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gh, login, ownersKey, online, sinceIso, version, tick])

  // Alertas de Dependabot: se piden todas las abiertas y se quedan las creadas después de `since`.
  const [alertsRaw, setAlertsRaw] = useState<AlertsState>({ state: 'loading' })
  const alertsAt = useRef(0)
  const alertsTick = useRef(0)
  const targets = useMemo(() => repos.filter((r) => !r.archived), [repos])
  useEffect(() => {
    if (!gh || !online || !version) return
    if (!targets.length) {
      setAlertsRaw({ state: 'ok', items: [] })
      return
    }
    // El botón de actualizar siempre vuelve a pedir; lo demás, como mucho cada 10 minutos.
    const forced = tick !== alertsTick.current
    alertsTick.current = tick
    if (!forced && Date.now() - alertsAt.current < ALERTS_EVERY) return
    alertsAt.current = Date.now()
    let cancelled = false
    let done = false
    const out: NewsItem[] = []
    let ok = 0
    let forbidden = 0
    let i = 0
    async function worker() {
      while (!cancelled && i < targets.length) {
        // Si los primeros repos dicen "sin permiso", el token no tiene el permiso: no seguimos pidiendo.
        if (forbidden >= 3 && ok === 0) return
        const repo = targets[i++]
        try {
          const alerts = await gh!.dependabotAlerts(repo)
          ok++
          for (const a of alerts) {
            out.push({
              key: `alert:${repo.id}:${a.number}`,
              kind: 'alert',
              title: a.security_advisory.summary,
              url: a.html_url,
              repoName: repo.full_name,
              repoId: repo.id,
              at: a.created_at,
              severity: a.security_vulnerability?.severity ?? a.security_advisory.severity,
            })
          }
        } catch (err) {
          // 403/404: Dependabot apagado en ese repo o el token sin permiso. Seguimos con los demás.
          if (err instanceof GitHubError && (err.status === 403 || err.status === 404)) forbidden++
        }
      }
    }
    Promise.all(Array.from({ length: Math.min(PARALLEL, targets.length) }, worker)).then(() => {
      done = true
      if (cancelled) return
      setAlertsRaw(ok === 0 && forbidden > 0 ? { state: 'forbidden' } : { state: 'ok', items: out })
    })
    return () => {
      cancelled = true
      // Si se cortó a mitad de camino, la próxima vez se vuelve a pedir.
      if (!done) alertsAt.current = 0
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gh, online, version, targets.length, tick])

  const items = useMemo(() => {
    if (!seen) return []
    const hidden = new Set(seen.hidden)
    const list: NewsItem[] = []
    // GitHub Actions que falló en la rama principal después de tu última visita.
    for (const r of repos) {
      const c = ci[r.id]
      if (r.archived || c?.kind !== 'fail' || !c.at || Date.parse(c.at) < since) continue
      list.push({
        key: `ci:${r.id}:${c.at}`,
        kind: 'ci',
        title: c.name ? `${c.name} falló` : 'GitHub Actions falló',
        url: c.url ?? `${r.html_url}/actions`,
        repoName: r.full_name,
        repoId: r.id,
        at: c.at,
      })
    }
    if (alertsRaw.state === 'ok') list.push(...alertsRaw.items.filter((a) => Date.parse(a.at) >= since))
    if (search.state === 'ok') list.push(...search.items.filter((a) => Date.parse(a.at) >= since))
    return list.filter((n) => !hidden.has(n.key)).sort((a, b) => b.at.localeCompare(a.at))
  }, [seen, since, repos, ci, alertsRaw, search])

  const markAllSeen = useCallback(() => {
    if (!login) return
    const next = { at: Date.now(), hidden: [] }
    saveSeen(login, next)
    setSeen(next)
  }, [login])

  const hide = useCallback(
    (k: string) => {
      if (!login) return
      setSeen((prev) => {
        if (!prev) return prev
        const next = { ...prev, hidden: [...prev.hidden, k] }
        saveSeen(login, next)
        return next
      })
    },
    [login],
  )

  const refresh = useCallback(() => setTick((t) => t + 1), [])

  return {
    items,
    since,
    first: !!seen?.first,
    loading: search.state === 'loading' || alertsRaw.state === 'loading',
    error: search.state === 'error' ? search.message : null,
    alerts: alertsRaw,
    refresh,
    markAllSeen,
    hide,
  }
}
