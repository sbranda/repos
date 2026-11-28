// Repos "olvidados": activos (no archivados) que no reciben un push hace meses.
// Cuántos meses cuentan se elige en la lista y se guarda en este navegador.

import { useCallback, useState } from 'react'
import type { Repo } from './github'
import { diasDesde, storage } from './util'

const KEY = 'repos:forgotten-months'

/** Opciones de meses sin push para considerar olvidado un repo. */
export const FORGOTTEN_MONTHS = [3, 6, 12, 24] as const
export type ForgottenMonths = (typeof FORGOTTEN_MONTHS)[number]
const DEFAULT: ForgottenMonths = 12

export const forgottenLabel = (m: ForgottenMonths) => (m === 12 ? '1 año' : m === 24 ? '2 años' : `${m} meses`)

/** Días equivalentes (mismo criterio que el filtro "Sin cambios hace…"). */
const days = (m: ForgottenMonths) => (m === 12 ? 365 : m === 24 ? 730 : m * 30)

export function isForgotten(r: Repo, months: ForgottenMonths): boolean {
  return !r.archived && diasDesde(r.pushed_at) >= days(months)
}

function load(): ForgottenMonths {
  const n = Number(storage.get(KEY))
  return (FORGOTTEN_MONTHS as readonly number[]).includes(n) ? (n as ForgottenMonths) : DEFAULT
}

export function useForgottenMonths(): [ForgottenMonths, (m: ForgottenMonths) => void] {
  const [months, setState] = useState<ForgottenMonths>(load)
  const set = useCallback((m: ForgottenMonths) => {
    setState(m)
    storage.set(KEY, String(m), true)
  }, [])
  return [months, set]
}
