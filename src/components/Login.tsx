import { useEffect, useState } from 'react'
import { Archive, Download, KeyRound, Layers, LogIn, ShieldCheck, WifiOff, Zap } from 'lucide-react'
import Logo from './Logo'
import { exchangeCode, oauthEnabled, startOAuth, takeOAuthReturn } from '../oauth'

const TOKEN_URL = 'https://github.com/settings/personal-access-tokens/new'
const CLASSIC_URL = 'https://github.com/settings/tokens/new?scopes=repo,security_events&description=Mis%20repos'

interface Props {
  onLogin: (token: string, remember: boolean) => Promise<void>
  onInstall: (() => void) | null
  online: boolean
}

export default function Login({ onLogin, onInstall, online }: Props) {
  const [token, setToken] = useState('')
  const [remember, setRemember] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [oauthBusy, setOauthBusy] = useState(false)

  // Volviendo de "Entrar con GitHub": cambiamos el code por el token y entramos.
  useEffect(() => {
    const ret = takeOAuthReturn()
    if (!ret) return
    if (ret.error || !ret.code) {
      setError(ret.error)
      return
    }
    setOauthBusy(true)
    exchangeCode(ret.code)
      .then((t) => onLogin(t, ret.remember))
      .catch((err) => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setOauthBusy(false))
  }, [onLogin])

  function github() {
    setError(null)
    setOauthBusy(true)
    startOAuth(remember)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    try {
      await onLogin(token.trim(), remember)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-glow" aria-hidden="true" />
      <main className="login">
        <header className="login-hero">
          <Logo size={56} />
          <h1>
            Tus repos, <span className="gradient-text">bajo control</span>
          </h1>
          <p className="muted">
            Buscá, ordená, editá y archivá todos tus repositorios de GitHub desde un solo lugar. Sirve para cualquier cuenta: entrás con{' '}
            {oauthEnabled ? 'GitHub' : 'tu token'} y ves tus repos.
          </p>
          <ul className="features">
            <li>
              <Layers size={16} /> Todo en una vista
            </li>
            <li>
              <Zap size={16} /> Acciones en lote
            </li>
            <li>
              <Archive size={16} /> Archivá lo viejo
            </li>
          </ul>
        </header>

        {onInstall && (
          <button className="install" onClick={onInstall}>
            <Download size={16} /> Instalar como app
          </button>
        )}
        {!online && (
          <p className="offline">
            <WifiOff size={16} /> Sin conexión. Conectate a internet para entrar.
          </p>
        )}

        <form onSubmit={submit} className="card login-card">
          {oauthEnabled && (
            <>
              <button type="button" className="primary big github-login" onClick={github} disabled={oauthBusy || loading || !online}>
                <LogIn size={18} /> {oauthBusy ? 'Entrando…' : 'Entrar con GitHub'}
              </button>
              <p className="or muted small">
                <span>o con un token personal</span>
              </p>
            </>
          )}
          <label htmlFor="token" className="field-label">
            <KeyRound size={16} /> Token personal de GitHub
          </label>
          <input
            id="token"
            type="password"
            autoComplete="off"
            placeholder="github_pat_…"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            required
          />
          <label className="check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
            {oauthEnabled ? 'Recordarme en este navegador' : 'Recordarlo en este navegador'}
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" className={oauthEnabled ? 'big' : 'primary big'} disabled={loading || oauthBusy || !token.trim() || !online}>
            {loading ? 'Entrando…' : 'Entrar'}
          </button>
          <p className="muted small secure">
            <ShieldCheck size={14} />{' '}
            {oauthEnabled
              ? 'Con cualquiera de las dos formas, el acceso se guarda solo en tu navegador y se usa únicamente con api.github.com.'
              : 'El token se guarda solo en tu navegador y se usa únicamente con api.github.com.'}
          </p>
        </form>

        <details className="card help">
          <summary>¿Cómo creo el token?</summary>
          {oauthEnabled && (
            <p className="small">
              Con <b>Entrar con GitHub</b> no hace falta. El token sirve si preferís elegir permisos más finos o repos sueltos.
            </p>
          )}
          <ol>
            <li>
              Abrí{' '}
              <a href={TOKEN_URL} target="_blank" rel="noreferrer">
                GitHub → Fine-grained token
              </a>
              .
            </li>
            <li>
              En <b>Repository access</b> elegí <b>All repositories</b>.
            </li>
            <li>
              En <b>Permissions → Repository</b> dale:
              <ul>
                <li>
                  <b>Administration</b>: Read and write (para renombrar, editar y archivar)
                </li>
                <li>
                  <b>Pages</b>: Read and write (para ver y activar sitios)
                </li>
                <li>
                  <b>Contents</b>: Read and write (para ver el README y borrar ramas mergeadas)
                </li>
                <li>
                  <b>Actions</b>, <b>Issues</b> y <b>Pull requests</b>: Read-only
                </li>
                <li>
                  <b>Dependabot alerts</b>: Read-only (para la pestaña Seguridad)
                </li>
              </ul>
            </li>
            <li>Generalo y pegalo arriba.</li>
          </ol>
          <p className="small">
            <b>¿Repos de organizaciones?</b> Un fine-grained token sirve para una sola cuenta: en <b>Resource owner</b> elegís tu usuario o una
            organización (puede que un admin de la organización lo tenga que aprobar). Para ver tu cuenta y tus organizaciones juntas, usá un{' '}
            <a href={CLASSIC_URL} target="_blank" rel="noreferrer">
              token classic
            </a>{' '}
            con los permisos <b>repo</b> y <b>security_events</b>. Si la organización usa SSO, después tocá <b>Configure SSO</b> en el token y autorizala.
          </p>
        </details>
      </main>
    </div>
  )
}
