// La app entera, como la usaría una persona: entrar, ver los repos, buscar,
// archivar en lote y salir. GitHub está simulado (ver fakeGitHub.ts).

import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import App from '../App'
import { daysAgo, installFakeGitHub, json, makeRepo, type FakeGitHub } from './fakeGitHub'

let api: FakeGitHub

beforeEach(() => {
  // El recorrido guiado tiene sus propias pruebas (tour.test.tsx); acá ya lo vio.
  localStorage.setItem('repos:tour:seba', '1')
  api = installFakeGitHub({
    repos: [
      makeRepo({ name: 'sitio-web', description: 'Mi página', topics: ['web'], pushed_at: daysAgo(1) }),
      makeRepo({ name: 'api', private: true, pushed_at: daysAgo(3) }),
      makeRepo({ name: 'viejo', pushed_at: daysAgo(500) }),
      makeRepo({ name: 'guardado', archived: true, pushed_at: daysAgo(900) }),
      makeRepo({ name: 'de-la-org', owner: { login: 'acme' }, pushed_at: daysAgo(2) }),
    ],
  })
})

async function entrarConToken(token = 'token-bueno') {
  const user = userEvent.setup()
  render(<App />)
  await user.type(await screen.findByLabelText(/Token personal de GitHub/), token)
  await user.click(screen.getByRole('button', { name: 'Entrar' }))
  return user
}

const tarjetas = () => screen.queryAllByRole('button').filter((b) => b.classList.contains('repo-row')).map((b) => within(b).getByText(/./, { selector: '.repo-name' }).textContent)

describe('la app', () => {
  it('entra con un token y muestra tus repos activos', async () => {
    await entrarConToken()
    expect(await screen.findByRole('heading', { name: /MiRepo/ })).toBeInTheDocument()
    await waitFor(() => expect(tarjetas()).toEqual(['sitio-web', 'api', 'viejo']))
    // Los archivados no se ven por defecto; los de la organización están en su propia cuenta.
    expect(screen.queryByText('guardado')).not.toBeInTheDocument()
  })

  it('con un token inválido avisa y se queda en la pantalla de entrada', async () => {
    await entrarConToken('token-malo')
    expect(await screen.findByRole('alert')).toHaveTextContent('El token no es válido o venció.')
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument()
  })

  it('recuerda el token y vuelve a entrar solo', async () => {
    localStorage.setItem('repos:token', 'token-bueno')
    render(<App />)
    await waitFor(() => expect(tarjetas()).toContain('sitio-web'))
  })

  it('si GitHub ya no acepta el token guardado, vuelve a pedirlo', async () => {
    localStorage.setItem('repos:token', 'vencido')
    render(<App />)
    expect(await screen.findByLabelText(/Token personal de GitHub/)).toBeInTheDocument()
    expect(localStorage.getItem('repos:token')).toBeNull()
  })

  it('el buscador filtra la lista', async () => {
    const user = await entrarConToken()
    await waitFor(() => expect(tarjetas()).toHaveLength(3))
    await user.type(screen.getByLabelText('Buscar'), 'página')
    expect(tarjetas()).toEqual(['sitio-web'])
    await user.clear(screen.getByLabelText('Buscar'))
    await user.selectOptions(screen.getByLabelText('Visibilidad'), 'private')
    expect(tarjetas()).toEqual(['api'])
  })

  it('se puede pasar a la organización o ver todas las cuentas', async () => {
    const user = await entrarConToken()
    await waitFor(() => expect(tarjetas()).toHaveLength(3))
    const select = screen.getByRole('combobox', { name: /cuenta/i })
    await user.selectOptions(select, 'acme')
    expect(tarjetas()).toEqual(['de-la-org'])
  })

  it('un favorito queda fijado arriba', async () => {
    const user = await entrarConToken()
    await waitFor(() => expect(tarjetas()).toHaveLength(3))
    await user.click(screen.getByRole('button', { name: 'Favorito: viejo' }))
    expect(tarjetas()).toEqual(['viejo', 'sitio-web', 'api'])
  })

  it('archiva en lote solo después de confirmar', async () => {
    const user = await entrarConToken()
    await waitFor(() => expect(tarjetas()).toHaveLength(3))
    await user.click(screen.getByLabelText('Seleccionar viejo'))
    await user.click(screen.getByLabelText('Seleccionar api'))
    await user.click(screen.getByRole('button', { name: 'Archivar' }))

    const dialog = await screen.findByRole('dialog')
    expect(dialog).toHaveTextContent('¿Archivar 2 repos?')
    const confirmar = within(dialog).getByRole('button', { name: 'Archivar' })
    // Hasta tildar que se entiende, no deja confirmar.
    expect(confirmar).toBeDisabled()
    expect(api.writes()).toHaveLength(0)
    await user.click(within(dialog).getByRole('checkbox'))
    await user.click(confirmar)

    expect(await screen.findByText(/2 de 2 aplicados/)).toBeInTheDocument()
    expect(api.writes().map((w) => `${w.method} ${w.path} ${JSON.stringify(w.body)}`).sort()).toEqual([
      'PATCH /repos/seba/api {"archived":true}',
      'PATCH /repos/seba/viejo {"archived":true}',
    ])
    // Ya archivados, salen de la lista de activos.
    expect(tarjetas()).toEqual(['sitio-web'])
  })

  it('cancelar no cambia nada en GitHub', async () => {
    const user = await entrarConToken()
    await waitFor(() => expect(tarjetas()).toHaveLength(3))
    await user.click(screen.getByLabelText('Seleccionar viejo'))
    await user.click(screen.getByRole('button', { name: 'Hacer privados' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(api.writes()).toHaveLength(0)
  })

  it('si un repo falla en el lote, dice cuál y por qué', async () => {
    api.on(({ method, path }) => (method === 'PATCH' && path === '/repos/seba/api' ? json({ message: 'Must have admin rights' }, 403) : undefined))
    const user = await entrarConToken()
    await waitFor(() => expect(tarjetas()).toHaveLength(3))
    await user.click(screen.getByLabelText('Seleccionar viejo'))
    await user.click(screen.getByLabelText('Seleccionar api'))
    await user.click(screen.getByRole('button', { name: 'Archivar' }))
    const dialog = await screen.findByRole('dialog')
    await user.click(within(dialog).getByRole('checkbox'))
    await user.click(within(dialog).getByRole('button', { name: 'Archivar' }))
    const aviso = await screen.findByText(/1 de 2 aplicados/)
    expect(aviso).toHaveTextContent('api:')
    expect(aviso).toHaveTextContent('Administration')
  })

  it('abre el detalle de un repo', async () => {
    const user = await entrarConToken()
    await waitFor(() => expect(tarjetas()).toHaveLength(3))
    await user.click(screen.getAllByRole('button').find((b) => b.classList.contains('repo-row') && b.textContent?.includes('sitio-web'))!)
    expect(await screen.findByRole('region', { name: 'Detalle de sitio-web' })).toBeInTheDocument()
  })

  it('edita la descripción de un repo desde el detalle, confirmando antes', async () => {
    const user = await entrarConToken()
    await waitFor(() => expect(tarjetas()).toHaveLength(3))
    await user.click(screen.getAllByRole('button').find((b) => b.classList.contains('repo-row') && b.textContent?.includes('api'))!)
    const detalle = await screen.findByRole('region', { name: 'Detalle de api' })
    const desc = within(detalle).getByLabelText('Descripción')
    await user.clear(desc)
    await user.type(desc, 'Servidor nuevo')
    await user.click(within(detalle).getByRole('button', { name: 'Guardar' }))
    const dialog = await screen.findByRole('dialog')
    expect(api.writes()).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: 'Confirmar' }))
    await waitFor(() => expect(api.writes()).toHaveLength(1))
    expect(api.writes()[0]).toMatchObject({ method: 'PATCH', path: '/repos/seba/api', body: { description: 'Servidor nuevo' } })
    // La tarjeta muestra la descripción nueva.
    await waitFor(() => expect(screen.getAllByText('Servidor nuevo').length).toBeGreaterThan(0))
  })

  it('cambia de pestaña a Resumen, Pendientes y Seguridad sin romperse', async () => {
    const user = await entrarConToken()
    await waitFor(() => expect(tarjetas()).toHaveLength(3))
    for (const tab of ['Resumen', 'Pendientes', 'Seguridad', 'Repos']) {
      await user.click(screen.getByRole('button', { name: tab }))
      expect(screen.getByRole('button', { name: tab })).toHaveAttribute('aria-current', 'page')
    }
    await waitFor(() => expect(tarjetas()).toHaveLength(3))
  })

  it('al salir borra el token y la lista guardada', async () => {
    const user = await entrarConToken()
    await waitFor(() => expect(tarjetas()).toHaveLength(3))
    await waitFor(() => expect(localStorage.getItem('repos:cache')).not.toBeNull())
    await user.click(screen.getByRole('button', { name: 'Salir' }))
    expect(await screen.findByLabelText(/Token personal de GitHub/)).toBeInTheDocument()
    expect(localStorage.getItem('repos:token')).toBeNull()
    expect(localStorage.getItem('repos:cache')).toBeNull()
  })
})
