// Selector de cuenta u organización, favoritos y meses para "olvidados".

import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useAccount } from '../accounts'
import { useFavorites } from '../favorites'
import { useForgottenMonths } from '../forgotten'
import { makeRepo } from './fakeGitHub'

const repos = [
  makeRepo({ name: 'mio' }),
  makeRepo({ name: 'otro-mio' }),
  makeRepo({ name: 'de-la-org', owner: { login: 'acme' } }),
]

describe('cuentas', () => {
  it('lista tu cuenta primero y arranca mostrándola', () => {
    const { result } = renderHook(() => useAccount('seba', repos))
    expect(result.current.owners).toEqual([
      { login: 'seba', count: 2, personal: true },
      { login: 'acme', count: 1, personal: false },
    ])
    expect(result.current.account).toBe('seba')
    expect(result.current.scoped.map((r) => r.name)).toEqual(['mio', 'otro-mio'])
  })

  it('cambiar de cuenta filtra y se recuerda', () => {
    const { result, rerender } = renderHook(() => useAccount('seba', repos))
    act(() => result.current.setAccount('acme'))
    expect(result.current.scoped.map((r) => r.name)).toEqual(['de-la-org'])
    expect(result.current.searchOwners).toEqual(['acme'])
    act(() => result.current.setAccount(''))
    expect(result.current.scoped).toHaveLength(3)
    expect(result.current.searchOwners).toEqual(['seba', 'acme'])
    rerender()
    const again = renderHook(() => useAccount('seba', repos))
    expect(again.result.current.account).toBe('')
  })

  it('con una sola cuenta no hay nada que elegir', () => {
    const { result } = renderHook(() => useAccount('seba', repos.slice(0, 2)))
    expect(result.current.account).toBe('')
    expect(result.current.scoped).toHaveLength(2)
  })
})

describe('favoritos', () => {
  it('se marcan, se desmarcan y se guardan por cuenta', () => {
    const { result } = renderHook(() => useFavorites('seba'))
    act(() => result.current.toggleFav(1))
    act(() => result.current.toggleFav(2))
    act(() => result.current.toggleFav(1))
    expect([...result.current.favs]).toEqual([2])
    expect([...renderHook(() => useFavorites('Seba')).result.current.favs]).toEqual([2])
    expect([...renderHook(() => useFavorites('otra')).result.current.favs]).toEqual([])
  })

  it('pasa los favoritos guardados con el formato viejo', () => {
    localStorage.setItem('repos:favs', '[7]')
    expect([...renderHook(() => useFavorites('seba')).result.current.favs]).toEqual([7])
    expect(localStorage.getItem('repos:favs')).toBeNull()
  })
})

describe('meses para olvidados', () => {
  it('arranca en 1 año y recuerda lo elegido', () => {
    const { result } = renderHook(() => useForgottenMonths())
    expect(result.current[0]).toBe(12)
    act(() => result.current[1](6))
    expect(renderHook(() => useForgottenMonths()).result.current[0]).toBe(6)
  })
})
