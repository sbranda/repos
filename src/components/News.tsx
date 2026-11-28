import { useEffect, useRef, useState } from 'react'
import { Bell, CheckCheck, CircleDot, CircleX, ExternalLink, EyeOff, GitPullRequest, GitPullRequestDraft, PartyPopper, RefreshCw, ShieldAlert, X } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { News, NewsItem, NewsKind } from '../news'
import { SEVERITY_LABEL } from './Security'
import { haceCuanto } from '../util'

interface Props {
  news: News
  online: boolean
  onOpenRepo: (id: number) => void
}

const GROUPS: { kind: NewsKind; title: string; icon: LucideIcon }[] = [
  { kind: 'ci', title: 'GitHub Actions que falló', icon: CircleX },
  { kind: 'alert', title: 'Alertas de seguridad nuevas', icon: ShieldAlert },
  { kind: 'pr', title: 'PRs nuevos', icon: GitPullRequest },
  { kind: 'issue', title: 'Issues nuevos', icon: CircleDot },
]

/** Campanita con la cantidad de novedades; al tocarla se abre el panel. */
export default function NewsButton({ news, online, onOpenRepo }: Props) {
  const [open, setOpen] = useState(false)
  const n = news.items.length
  const label = n ? `Novedades: ${n} sin ver` : 'Novedades'
  return (
    <>
      <button className={`icon-btn news-btn${n ? ' has-news' : ''}`} onClick={() => setOpen(true)} title={label} aria-label={label} aria-haspopup="dialog">
        <Bell size={18} />
        {n > 0 && (
          <span className="news-count" aria-hidden="true">
            {n > 99 ? '99+' : n}
          </span>
        )}
      </button>
      {open && <NewsPanel news={news} online={online} onClose={() => setOpen(false)} onOpenRepo={(id) => { setOpen(false); onOpenRepo(id) }} />}
    </>
  )
}

function NewsPanel({ news, online, onClose, onOpenRepo }: { news: News; online: boolean; onClose: () => void; onOpenRepo: (id: number) => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])

  const { items } = news
  const sinceText = news.first ? 'de los últimos 7 días' : `desde tu última visita (${haceCuanto(new Date(news.since).toISOString())})`

  return (
    <dialog
      ref={ref}
      className="news-panel"
      aria-labelledby="news-title"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      // Tocar afuera del panel (en el fondo oscuro) lo cierra.
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="news-inner">
        <header className="news-head">
          <div>
            <h2 id="news-title">Novedades</h2>
            <p className="muted small">Lo nuevo {sinceText}.</p>
          </div>
          <div className="row">
            <button className="icon-btn" onClick={news.refresh} disabled={news.loading || !online} title="Actualizar" aria-label="Actualizar novedades">
              <RefreshCw size={18} className={news.loading ? 'spin' : ''} />
            </button>
            <button className="icon-btn" onClick={onClose} title="Cerrar" aria-label="Cerrar novedades" autoFocus>
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="news-body">
          {!online && <p className="muted small">Sin conexión: las novedades se actualizan cuando vuelve internet.</p>}
          {news.error && <p className="error small" role="alert">No se pudieron traer los PRs e issues nuevos: {news.error}</p>}

          {items.length === 0 ? (
            news.loading ? (
              <p className="muted news-empty">Buscando novedades…</p>
            ) : (
              <div className="news-empty">
                <PartyPopper size={28} aria-hidden="true" />
                <p><strong>Estás al día.</strong></p>
                <p className="muted small">Cuando haya PRs o issues nuevos, Actions que falle o alertas nuevas, te avisamos acá.</p>
              </div>
            )
          ) : (
            GROUPS.map((g) => {
              const list = items.filter((i) => i.kind === g.kind)
              if (!list.length) return null
              return (
                <section key={g.kind} className="news-group" aria-labelledby={`news-${g.kind}`}>
                  <h3 id={`news-${g.kind}`}>
                    <g.icon size={16} aria-hidden="true" /> {g.title} <span className="seg-count">{list.length}</span>
                  </h3>
                  <ul className="news-list">
                    {list.map((i) => (
                      <NewsRow key={i.key} item={i} onHide={() => news.hide(i.key)} onOpenRepo={onOpenRepo} />
                    ))}
                  </ul>
                </section>
              )
            })
          )}

          {news.alerts.state === 'forbidden' && (
            <p className="muted small news-note">
              Para avisarte de alertas de seguridad nuevas, el token necesita el permiso <strong>Dependabot alerts: Read-only</strong>.
            </p>
          )}
          {news.loading && items.length > 0 && <p className="muted small news-note">Buscando más…</p>}
        </div>

        <footer className="news-foot">
          <button className="primary" onClick={news.markAllSeen} disabled={!items.length}>
            <CheckCheck size={16} /> Marcar todo como visto
          </button>
        </footer>
      </div>
    </dialog>
  )
}

function NewsRow({ item: i, onHide, onOpenRepo }: { item: NewsItem; onHide: () => void; onOpenRepo: (id: number) => void }) {
  const Icon = i.kind === 'pr' ? (i.draft ? GitPullRequestDraft : GitPullRequest) : i.kind === 'issue' ? CircleDot : i.kind === 'ci' ? CircleX : ShieldAlert
  return (
    <li className="news-item">
      <span className={`inbox-icon news-icon ${i.kind}`} aria-hidden="true">
        <Icon size={16} />
      </span>
      <div className="inbox-main">
        <a className="inbox-title" href={i.url} target="_blank" rel="noreferrer">
          {i.title} <ExternalLink size={13} aria-hidden="true" />
        </a>
        <div className="inbox-meta">
          {i.repoId ? (
            <button className="repo-link" onClick={() => onOpenRepo(i.repoId!)} title={`Abrir ${i.repoName}`}>
              {i.repoName}
            </button>
          ) : (
            <span>{i.repoName}</span>
          )}
          {i.severity && <span className={`sev-badge ${i.severity}`}>{SEVERITY_LABEL[i.severity]}</span>}
          {i.author && (
            <span className="inbox-author">
              <img src={i.author.avatar_url} alt="" width={16} height={16} loading="lazy" />
              {i.author.login}
            </span>
          )}
          <span>{haceCuanto(i.at)}</span>
        </div>
      </div>
      <button className="icon-btn news-hide" onClick={onHide} title="Ya lo vi (ocultar)" aria-label={`Ocultar: ${i.title}`}>
        <EyeOff size={16} />
      </button>
    </li>
  )
}
