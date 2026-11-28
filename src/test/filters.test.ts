// Filtros, orden, favoritos y "olvidados" de la lista de repos.

import { describe, expect, it } from 'vitest'
import { applyFilters, allTopics, DEFAULT_FILTERS, type Filters } from '../components/RepoList'
import { isForgotten } from '../forgotten'
import { normalizeTopic, sameTopics } from '../topics'
import { daysAgo, makeRepo } from './fakeGitHub'

const web = makeRepo({ name: 'sitio-web', description: 'Mi página personal', topics: ['web'], has_pages: true, pushed_at: daysAgo(1), stargazers_count: 3 })
const api = makeRepo({ name: 'api', private: true, language: 'Go', pushed_at: daysAgo(10), stargazers_count: 10 })
const viejo = makeRepo({ name: 'viejo', language: null, pushed_at: daysAgo(400) })
const archivado = makeRepo({ name: 'archivado', archived: true, pushed_at: daysAgo(900) })
const fork = makeRepo({ name: 'copia', fork: true, pushed_at: daysAgo(5) })
const all = [viejo, api, archivado, web, fork]

const names = (f: Partial<Filters>, favs = new Set<number>()) => applyFilters(all, { ...DEFAULT_FILTERS, ...f }, {}, favs).map((r) => r.name)

describe('filtros de la lista', () => {
  it('por defecto muestra los activos, del push más nuevo al más viejo', () => {
    expect(names({})).toEqual(['sitio-web', 'copia', 'api', 'viejo'])
  })

  it('busca por nombre, descripción o etiqueta, sin importar mayúsculas', () => {
    expect(names({ text: 'API' })).toEqual(['api'])
    expect(names({ text: 'página' })).toEqual(['sitio-web'])
    expect(names({ text: 'web' })).toEqual(['sitio-web'])
  })

  it('filtra por visibilidad, archivados, forks, sitio y lenguaje', () => {
    expect(names({ visibility: 'private' })).toEqual(['api'])
    expect(names({ status: 'archived' })).toEqual(['archivado'])
    expect(names({ status: 'all' })).toHaveLength(5)
    expect(names({ forks: false })).not.toContain('copia')
    expect(names({ pages: 'with' })).toEqual(['sitio-web'])
    expect(names({ language: 'Go' })).toEqual(['api'])
    expect(names({ language: 'Sin lenguaje' })).toEqual(['viejo'])
    expect(names({ topic: 'web' })).toEqual(['sitio-web'])
  })

  it('filtra por "sin cambios hace…"', () => {
    expect(names({ inactive: 365 })).toEqual(['viejo'])
  })

  it('ordena por nombre o por estrellas', () => {
    expect(names({ sort: 'name' })).toEqual(['api', 'copia', 'sitio-web', 'viejo'])
    expect(names({ sort: 'stars' })[0]).toBe('api')
  })

  it('los favoritos van siempre primero', () => {
    expect(names({ sort: 'name' }, new Set([viejo.id]))).toEqual(['viejo', 'api', 'copia', 'sitio-web'])
    expect(names({ onlyFavs: true }, new Set([viejo.id]))).toEqual(['viejo'])
  })

  it('filtra por el estado de GitHub Actions', () => {
    const ci = { [api.id]: { kind: 'fail' as const, pushed: null, checked: 0 } }
    expect(applyFilters(all, { ...DEFAULT_FILTERS, ci: 'fail' }, ci).map((r) => r.name)).toEqual(['api'])
  })

  it('cuenta las etiquetas que se usan', () => {
    const b = makeRepo({ name: 'b', topics: ['web', 'react'] })
    expect(allTopics([web, b])).toEqual([['web', 2], ['react', 1]])
  })
})

describe('repos olvidados', () => {
  it('son los activos sin push hace más del tiempo elegido', () => {
    expect(isForgotten(viejo, 12)).toBe(true)
    expect(isForgotten(viejo, 24)).toBe(false)
    expect(isForgotten(api, 3)).toBe(false)
    // Un archivado ya está guardado: no cuenta como olvidado.
    expect(isForgotten(archivado, 3)).toBe(false)
    expect(names({ onlyForgotten: true })).toEqual(['viejo'])
  })
})

describe('etiquetas', () => {
  it('convierte lo escrito en una etiqueta válida para GitHub', () => {
    expect(normalizeTopic('Publicación Web')).toBe('publicacion-web')
    expect(normalizeTopic('  mi_proyecto!! ')).toBe('mi-proyecto')
    expect(normalizeTopic('--a--b--')).toBe('a-b')
    expect(normalizeTopic('¡!')).toBe('')
    expect(normalizeTopic('x'.repeat(80))).toHaveLength(50)
  })

  it('compara listas de etiquetas', () => {
    expect(sameTopics(['a', 'b'], ['a', 'b'])).toBe(true)
    expect(sameTopics(['a', 'b'], ['b', 'a'])).toBe(false)
  })
})
