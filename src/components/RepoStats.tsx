import { useEffect, useState } from 'react'
import { Code2, Eye, GitCommitHorizontal, KeyRound } from 'lucide-react'
import { GitHubError, type GitHub, type Repo, type Traffic, type WeekActivity } from '../github'
import { languageColor } from '../languages'

interface Props {
  gh: GitHub
  repo: Repo
}

type Load<T> = { state: 'loading' } | { state: 'ok'; data: T } | { state: 'error'; message: string; forbidden?: boolean }

function useLoad<T>(load: () => Promise<T>, key: string): Load<T> {
  const [s, setS] = useState<Load<T>>({ state: 'loading' })
  useEffect(() => {
    let alive = true
    setS({ state: 'loading' })
    load().then(
      (data) => alive && setS({ state: 'ok', data }),
      (err) =>
        alive &&
        setS({
          state: 'error',
          message: err instanceof Error ? err.message : String(err),
          forbidden: err instanceof GitHubError && err.message === 'traffic-forbidden',
        }),
    )
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return s
}

const nf = new Intl.NumberFormat('es-AR')
const dayFmt = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const monthFmt = new Intl.DateTimeFormat('es-AR', { month: 'short', timeZone: 'UTC' })

/** Gráficos de un repo: commits por semana, lenguajes y visitas. */
export default function RepoStats({ gh, repo }: Props) {
  const key = repo.full_name
  const activity = useLoad(() => gh.commitActivity(repo), key)
  const langs = useLoad(() => gh.languages(repo), key)
  // Las visitas solo las ve quien puede escribir en el repo: si sabemos que no podés, ni preguntamos.
  const canSeeTraffic = repo.permissions ? repo.permissions.push || repo.permissions.admin : true
  const traffic = useLoad(
    () =>
      canSeeTraffic
        ? Promise.all([gh.traffic(repo, 'views'), gh.traffic(repo, 'clones')])
        : Promise.reject(new GitHubError(403, 'traffic-forbidden')),
    key,
  )

  return (
    <div className="repo-stats">
      <section className="chart-card" aria-labelledby="st-commits">
        <h4 id="st-commits">
          <GitCommitHorizontal size={15} /> Commits por semana
          <span className="muted small chart-sub">último año · rama principal</span>
        </h4>
        <Commits s={activity} />
      </section>

      <section className="chart-card" aria-labelledby="st-langs">
        <h4 id="st-langs">
          <Code2 size={15} /> Lenguajes
        </h4>
        <Languages s={langs} />
      </section>

      <section className="chart-card" aria-labelledby="st-traffic">
        <h4 id="st-traffic">
          <Eye size={15} /> Visitas
          <span className="muted small chart-sub">últimos 14 días</span>
        </h4>
        <Visits s={traffic} repo={repo} />
      </section>
    </div>
  )
}

function Commits({ s }: { s: Load<WeekActivity[] | 'computing'> }) {
  if (s.state === 'loading') return <Skeleton />
  if (s.state === 'error') return <p className="error small" role="alert">{s.message}</p>
  if (s.data === 'computing')
    return <p className="muted small">GitHub todavía está calculando los números de este repo. Volvé a abrir el detalle en un rato.</p>
  const weeks = s.data
  const total = weeks.reduce((n, w) => n + w.total, 0)
  if (!total) return <p className="muted small">No hubo commits en el último año.</p>
  const active = weeks.filter((w) => w.total > 0).length
  const best = weeks.reduce((a, b) => (b.total > a.total ? b : a))
  const recent = weeks.slice(-4).reduce((n, w) => n + w.total, 0)
  let month = 0
  const bars = weeks.map((w) => {
    const d = new Date(w.week * 1000)
    // Marcamos el mes en la primera semana que empieza en él; en celular, uno sí y uno no.
    const tick = d.getUTCDate() <= 7 ? monthFmt.format(d).replace('.', '') : ''
    return { label: `Semana del ${dayFmt.format(d)}`, value: w.total, tick, odd: tick ? month++ % 2 === 1 : false }
  })
  return (
    <>
      <Figures
        items={[
          [nf.format(total), 'en el año'],
          [nf.format(recent), 'últimas 4 semanas'],
          [`${active} de ${weeks.length}`, 'semanas con commits'],
        ]}
      />
      <Columns bars={bars} unit={(n) => `${nf.format(n)} commit${n === 1 ? '' : 's'}`} ticksEvery="month" />
      <p className="muted small chart-note">La semana con más: {bars[weeks.indexOf(best)].label.toLowerCase()}, con {nf.format(best.total)}.</p>
    </>
  )
}

const MAX_LANGS = 6

function Languages({ s }: { s: Load<Record<string, number>> }) {
  if (s.state === 'loading') return <Skeleton short />
  if (s.state === 'error') return <p className="error small" role="alert">{s.message}</p>
  const entries = Object.entries(s.data).sort((a, b) => b[1] - a[1])
  const total = entries.reduce((n, [, b]) => n + b, 0)
  if (!total) return <p className="muted small">GitHub no detectó código en este repo.</p>
  // Más de 6 lenguajes se juntan en "Otros" para que la barra se pueda leer.
  const shown = entries.slice(0, MAX_LANGS)
  const rest = entries.slice(MAX_LANGS).reduce((n, [, b]) => n + b, 0)
  const rows: { name: string; bytes: number; color: string }[] = shown.map(([name, bytes]) => ({ name, bytes, color: languageColor(name) }))
  if (rest) rows.push({ name: `Otros (${entries.length - MAX_LANGS})`, bytes: rest, color: 'var(--muted)' })
  const pct = (b: number) => {
    const p = (b / total) * 100
    return p < 0.1 ? '<0,1 %' : `${p.toFixed(1).replace('.', ',')} %`
  }
  return (
    <>
      <div className="lang-bar" role="img" aria-label={rows.map((r) => `${r.name} ${pct(r.bytes)}`).join(', ')}>
        {rows.map((r) => (
          <span key={r.name} style={{ flexGrow: r.bytes, background: r.color }} title={`${r.name}: ${pct(r.bytes)}`} />
        ))}
      </div>
      <ul className="lang-legend">
        {rows.map((r) => (
          <li key={r.name}>
            <span className="lang-dot" style={{ background: r.color }} aria-hidden="true" />
            <span className="lang-name">{r.name}</span>
            <span className="lang-pct">{pct(r.bytes)}</span>
            <span className="muted small lang-size">{size(r.bytes)}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

function size(b: number) {
  if (b < 1024) return `${b} B`
  if (b < 1024 * 1024) return `${nf.format(Math.round(b / 1024))} KB`
  return `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`
}

const TOKENS_URL = 'https://github.com/settings/personal-access-tokens'

function Visits({ s, repo }: { s: Load<[Traffic, Traffic]>; repo: Repo }) {
  if (s.state === 'loading') return <Skeleton />
  if (s.state === 'error') {
    if (!s.forbidden) return <p className="error small" role="alert">{s.message}</p>
    const noAccess = repo.permissions && !repo.permissions.push && !repo.permissions.admin
    return (
      <div className="perm-note">
        <KeyRound size={18} aria-hidden="true" />
        {noAccess ? (
          <p>
            GitHub solo muestra las visitas a quien puede escribir en el repo, y en <strong>{repo.full_name}</strong> tenés acceso de
            lectura. Pedile a quien lo administra que te dé permiso de escritura.
          </p>
        ) : (
          <p>
            GitHub no dejó ver las visitas. Si entraste con un token personal, tiene que tener el permiso{' '}
            <strong>Administration: Read-only</strong> para este repo (en un token classic alcanza con <code>repo</code>).{' '}
            <a href={TOKENS_URL} target="_blank" rel="noreferrer">
              Editar tus tokens
            </a>
            . Después salí y volvé a entrar.
          </p>
        )}
      </div>
    )
  }
  const [views, clones] = s.data
  const days = last14(views.days)
  return (
    <>
      <Figures
        items={[
          [nf.format(views.count), 'visitas'],
          [nf.format(views.uniques), 'visitantes únicos'],
          [nf.format(clones.count), `clones (${nf.format(clones.uniques)} únicos)`],
        ]}
      />
      {views.count ? (
        <Columns
          bars={days.map((d) => ({
            label: dayFmt.format(d.date),
            value: d.count,
            extra: `${nf.format(d.uniques)} único${d.uniques === 1 ? '' : 's'}`,
            tick: dayFmt.format(d.date),
          }))}
          unit={(n) => `${nf.format(n)} visita${n === 1 ? '' : 's'}`}
          ticksEvery="ends"
        />
      ) : (
        <p className="muted small">Nadie visitó la página del repo en GitHub en estos 14 días.</p>
      )}
      <p className="muted small chart-note">Son visitas a la página del repo en github.com, no a su sitio de Pages.</p>
    </>
  )
}

/** GitHub no manda los días sin visitas: completamos los 14 con ceros. */
function last14(days: Traffic['days']) {
  const byDay = new Map(days.map((d) => [d.timestamp.slice(0, 10), d]))
  const out: { date: Date; count: number; uniques: number }[] = []
  const today = new Date()
  const base = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  for (let i = 13; i >= 0; i--) {
    const date = new Date(base - i * 86400000)
    const d = byDay.get(date.toISOString().slice(0, 10))
    out.push({ date, count: d?.count ?? 0, uniques: d?.uniques ?? 0 })
  }
  return out
}

function Figures({ items }: { items: [string, string][] }) {
  return (
    <dl className="figures">
      {items.map(([v, l]) => (
        <div key={l}>
          <dt>{l}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

interface Bar {
  label: string
  value: number
  extra?: string
  tick: string
  odd?: boolean
}

/** Columnas verticales con un cartel al pasar el mouse, tocar o moverse con el teclado. */
function Columns({ bars, unit, ticksEvery }: { bars: Bar[]; unit: (n: number) => string; ticksEvery: 'month' | 'ends' }) {
  const [active, setActive] = useState<number | null>(null)
  const max = Math.max(1, ...bars.map((b) => b.value))
  const top = niceMax(max)
  const a = active !== null ? bars[active] : null
  return (
    <div className="columns-chart">
      <div className="columns-axis" aria-hidden="true">
        <span>{nf.format(top)}</span>
        <span>{nf.format(top / 2)}</span>
        <span>0</span>
      </div>
      <div className="columns-plot">
        <div
          className="columns"
          role="list"
          onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
          style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}
        >
          {bars.map((b, i) => (
            <button
              key={i}
              type="button"
              role="listitem"
              className={`col${i === active ? ' active' : ''}`}
              aria-label={`${b.label}: ${unit(b.value)}${b.extra ? `, ${b.extra}` : ''}`}
              onPointerEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              onClick={() => setActive(i)}
            >
              <span className="col-fill" style={{ height: b.value ? `max(3px, ${(b.value / top) * 100}%)` : 0 }} />
            </button>
          ))}
          {a && active !== null && (
            <div
              className="col-tip"
              role="status"
              style={{ left: `${((active + 0.5) / bars.length) * 100}%` }}
              data-edge={active < bars.length * 0.2 ? 'start' : active > bars.length * 0.8 ? 'end' : undefined}
            >
              <strong>{unit(a.value)}</strong>
              <span>{a.label}</span>
              {a.extra && <span>{a.extra}</span>}
            </div>
          )}
        </div>
        <div className="columns-ticks" aria-hidden="true" style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }}>
          {bars.map((b, i) => (
            <span key={i} className={b.odd ? 'odd' : undefined}>{ticksEvery === 'month' ? b.tick : i === 0 || i === bars.length - 1 ? b.tick : ''}</span>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Un tope "redondo" para el eje (1, 2, 5, 10, 20, 50…), siempre par para que la mitad sea entera. */
function niceMax(n: number) {
  if (n <= 2) return 2
  const p = 10 ** Math.floor(Math.log10(n))
  for (const m of [1, 2, 4, 6, 8, 10]) if (m * p >= n) return m * p
  return 10 * p
}

function Skeleton({ short }: { short?: boolean }) {
  return <div className={`chart-skeleton${short ? ' short' : ''}`} aria-label="Cargando…" role="status" />
}
