import { useEffect, useState } from 'react'
import Logo from './Logo'

export const SPLASH_MS = 3000
const FADE_MS = 300
const TICK_MS = 50

/**
 * Pantalla de bienvenida al abrir la app: el ícono, una barra que se llena en 3 segundos
 * y el lema. La app ya se va cargando debajo; al terminar se desvanece y desaparece.
 */
export default function Splash({ duration = SPLASH_MS }: { duration?: number }) {
  const [progress, setProgress] = useState(0)
  const [leaving, setLeaving] = useState(false)
  const [gone, setGone] = useState(false)

  useEffect(() => {
    const start = Date.now()
    const tick = setInterval(() => {
      const p = Math.min(100, ((Date.now() - start) / duration) * 100)
      setProgress(p)
      if (p >= 100) clearInterval(tick)
    }, TICK_MS)
    const leave = setTimeout(() => setLeaving(true), duration)
    const end = setTimeout(() => setGone(true), duration + FADE_MS)
    return () => {
      clearInterval(tick)
      clearTimeout(leave)
      clearTimeout(end)
    }
  }, [duration])

  if (gone) return null
  const value = Math.round(progress)
  return (
    <div className={`splash${leaving ? ' leaving' : ''}`} role="status" aria-live="polite" data-testid="splash">
      <div className="splash-inner">
        <Logo size={112} />
        <div
          className="splash-bar"
          role="progressbar"
          aria-label="Cargando"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={value}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
        <p className="splash-sub">MiRepo: tus proyectos, en orden</p>
      </div>
    </div>
  )
}
