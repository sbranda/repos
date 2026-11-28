import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { availableSteps, type TourStep } from '../tour'

const GAP = 12
const MARGIN = 16
const PAD = 6

interface Box {
  top: number
  left: number
  width: number
  height: number
}

function measure(sel: string | undefined): Box | null {
  if (!sel) return null
  const el = document.querySelector<HTMLElement>(sel)
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (!r.width && !r.height) return null
  return { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 }
}

/** Dónde va el globito: abajo del elemento si entra, si no arriba, y si no, centrado. */
function place(box: Box | null, w: number, h: number): { top: number; left: number } {
  const vw = window.innerWidth
  const vh = window.innerHeight
  if (!box) return { top: Math.max(MARGIN, (vh - h) / 2), left: Math.max(MARGIN, (vw - w) / 2) }
  const left = Math.min(Math.max(MARGIN, box.left + box.width / 2 - w / 2), vw - w - MARGIN)
  const below = box.top + box.height + GAP
  if (below + h <= vh - MARGIN) return { top: below, left }
  const above = box.top - GAP - h
  if (above >= MARGIN) return { top: above, left }
  return { top: Math.max(MARGIN, vh - h - MARGIN), left }
}

interface Props {
  onClose: () => void
  steps?: TourStep[]
}

/**
 * Recorrido guiado: oscurece la pantalla, resalta una parte de la app por vez y explica
 * para qué sirve en un globito. Flechas o Enter para avanzar, Escape para saltear.
 */
export default function Tour({ onClose, steps: allSteps }: Props) {
  // Los pasos se eligen al empezar: si la cuenta no tiene organizaciones, no hablamos del selector.
  const [steps] = useState(() => availableSteps(allSteps))
  const [i, setI] = useState(0)
  const [box, setBox] = useState<Box | null>(null)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const primary = useRef<HTMLButtonElement>(null)
  const step = steps[i]
  const last = i === steps.length - 1

  const next = useCallback(() => (last ? onClose() : setI((n) => n + 1)), [last, onClose])
  const back = useCallback(() => setI((n) => Math.max(0, n - 1)), [])

  // Al cambiar de paso, llevamos el elemento a la vista y lo medimos.
  useLayoutEffect(() => {
    const el = step?.target ? document.querySelector<HTMLElement>(step.target) : null
    if (el) {
      const r = el.getBoundingClientRect()
      if (r.top < 80 || r.bottom > window.innerHeight - 80) el.scrollIntoView({ block: 'center' })
    }
    setBox(measure(step?.target))
  }, [step])

  // Si la pantalla cambia (girar el celular, scroll, la lista termina de cargar), volvemos a medir.
  useEffect(() => {
    let frame = 0
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setBox(measure(step?.target)))
    }
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [step])

  useLayoutEffect(() => {
    const el = bubble.current
    if (!el) return
    setPos(place(box, el.offsetWidth, el.offsetHeight))
  }, [box, i])

  useEffect(() => {
    primary.current?.focus({ preventScroll: true })
  }, [i])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (['Escape', 'ArrowRight', 'ArrowLeft'].includes(e.key)) e.stopPropagation()
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'ArrowRight') {
        e.preventDefault()
        next()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        back()
      } else if (e.key === 'Tab') {
        // El foco no se escapa del globito mientras dura el recorrido.
        const items = bubble.current?.querySelectorAll<HTMLElement>('button')
        if (!items?.length) return
        const first = items[0]
        const end = items[items.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          end.focus()
        } else if (!e.shiftKey && document.activeElement === end) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [next, back, onClose])

  if (!step) return null
  return (
    <div className="tour" data-testid="tour">
      {/* Tapa la app para que no se toque nada sin querer durante el recorrido. */}
      <div className={`tour-shade${box ? '' : ' full'}`} aria-hidden="true" />
      {box && <div className="tour-spot" style={box} aria-hidden="true" />}
      <div
        ref={bubble}
        className={`tour-bubble${pos ? '' : ' measuring'}`}
        style={pos ?? undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-text"
      >
        <div className="tour-head">
          <span className="tour-count">
            {i + 1} de {steps.length}
          </span>
          <button className="icon-btn tour-close" onClick={onClose} aria-label="Saltear el recorrido" title="Saltear">
            <X size={18} />
          </button>
        </div>
        <h2 id="tour-title">{step.title}</h2>
        <p id="tour-text">{step.text}</p>
        <div className="tour-dots" aria-hidden="true">
          {steps.map((s, n) => (
            <span key={s.title} className={n === i ? 'on' : n < i ? 'done' : ''} />
          ))}
        </div>
        <div className="tour-actions">
          {i === 0 ? (
            <button className="link-btn" onClick={onClose}>
              Saltear
            </button>
          ) : (
            <button onClick={back}>
              <ArrowLeft size={16} /> Atrás
            </button>
          )}
          <button ref={primary} className="primary" onClick={next}>
            {i === 0 ? 'Empezar' : last ? 'Listo' : 'Siguiente'} {!last && <ArrowRight size={16} />}
          </button>
        </div>
      </div>
    </div>
  )
}
