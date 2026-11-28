// El recorrido guiado: aparece la primera vez, se puede saltear, recorrer y repetir.

import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../App'
import { availableSteps, markTourSeen, tourSeen, TOUR_STEPS } from '../tour'
import { daysAgo, installFakeGitHub, makeRepo } from './fakeGitHub'

beforeEach(() => {
  installFakeGitHub({
    repos: [makeRepo({ name: 'sitio-web', pushed_at: daysAgo(1) }), makeRepo({ name: 'api', pushed_at: daysAgo(3) })],
  })
})

async function entrar() {
  const user = userEvent.setup()
  render(<App />)
  await user.type(await screen.findByLabelText(/Token personal de GitHub/), 'token-bueno')
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
  return user
}

const globito = (titulo: string | RegExp) => screen.findByRole('dialog', { name: titulo }, { timeout: 3000 })

describe('recorrido guiado', () => {
  it('aparece la primera vez que entrás y se puede saltear', async () => {
    const user = await entrar()
    await globito('¡Bienvenido a MiRepo!')
    await user.click(screen.getByRole('button', { name: 'Saltear' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(tourSeen('seba')).toBe(true)
  })

  it('no vuelve a aparecer si esa cuenta ya lo vio', async () => {
    markTourSeen('Seba')
    localStorage.setItem('repos:token', 'token-bueno')
    render(<App />)
    await screen.findByText('sitio-web')
    await new Promise((r) => setTimeout(r, 700))
    expect(screen.queryByTestId('tour')).not.toBeInTheDocument()
  })

  it('se recorre paso a paso con botones y flechas, y termina en el botón de ayuda', async () => {
    const user = await entrar()
    await globito('¡Bienvenido a MiRepo!')
    await user.click(screen.getByRole('button', { name: /Empezar/ }))
    expect(screen.getByRole('dialog', { name: 'Cuatro vistas' })).toBeInTheDocument()
    await user.keyboard('{ArrowRight}')
    // Sin organizaciones no hay selector de cuenta: ese paso se saltea.
    expect(screen.getByRole('dialog', { name: 'Buscá y filtrá' })).toBeInTheDocument()
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('dialog', { name: 'Cuatro vistas' })).toBeInTheDocument()
    const total = TOUR_STEPS.length - 1
    expect(screen.getByText(`2 de ${total}`)).toBeInTheDocument()
    for (let n = 2; n < total; n++) await user.click(screen.getByRole('button', { name: /Siguiente/ }))
    expect(screen.getByRole('dialog', { name: '¿Querés repasarlo?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Listo' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(tourSeen('seba')).toBe(true)
  })

  it('Escape lo cierra y el botón de ayuda lo repite', async () => {
    const user = await entrar()
    await globito('¡Bienvenido a MiRepo!')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ver el recorrido de la app' })).toHaveFocus())
    await user.click(screen.getByRole('button', { name: 'Ver el recorrido de la app' }))
    expect(screen.getByRole('dialog', { name: '¡Bienvenido a MiRepo!' })).toBeInTheDocument()
  })

  it('se guarda aparte para cada cuenta', () => {
    markTourSeen('seba')
    expect(tourSeen('SEBA')).toBe(true)
    expect(tourSeen('otra')).toBe(false)
  })

  it('saltea los pasos que no tienen dónde apuntar', () => {
    const root = document.createElement('div')
    root.innerHTML = '<div class="news-btn"></div>'
    const titles = availableSteps(TOUR_STEPS, root).map((s) => s.title)
    expect(titles).toEqual(['¡Bienvenido a MiRepo!', 'Novedades'])
  })
})
