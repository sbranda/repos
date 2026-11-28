// "Limpiar ramas": solo se ofrece borrar las que ya están mergeadas.

import { describe, expect, it, vi } from 'vitest'
import { analyzeBranches, DELETABLE } from '../branches'
import type { GitHub } from '../github'
import { makeRepo } from './fakeGitHub'

const repo = makeRepo({ name: 'app' })
const date = (d: string) => ({ commit: { committer: { date: d } } })

function fakeGh() {
  return {
    listBranches: vi.fn().mockResolvedValue([
      { name: 'main', protected: false, commit: { sha: 'm' } },
      { name: 'protegida', protected: true, commit: { sha: 'p' } },
      { name: 'con-pr-abierto', protected: false, commit: { sha: 'o' } },
      { name: 'squash', protected: false, commit: { sha: 's1' } },
      { name: 'squash-con-mas-commits', protected: false, commit: { sha: 's3' } },
      { name: 'contenida', protected: false, commit: { sha: 'c' } },
      { name: 'sin-mergear', protected: false, commit: { sha: 'u' } },
    ]),
    listPulls: vi.fn().mockResolvedValue([{ number: 1, head: { ref: 'con-pr-abierto' } }]),
    listClosedPulls: vi.fn().mockResolvedValue([
      { number: 2, html_url: 'pr2', merged_at: '2026-01-01T00:00:00Z', head: { ref: 'squash', sha: 's1' } },
      { number: 3, html_url: 'pr3', merged_at: '2026-02-01T00:00:00Z', head: { ref: 'squash-con-mas-commits', sha: 's2' } },
      // Un PR cerrado sin mergear no cuenta.
      { number: 4, html_url: 'pr4', merged_at: null, head: { ref: 'sin-mergear', sha: 'u' } },
    ]),
    compare: vi.fn(async (_r: unknown, _base: string, head: string) => {
      if (head === 'contenida') return { ahead_by: 0, merge_base_commit: date('2025-06-01T00:00:00Z') }
      return { ahead_by: 2, merge_base_commit: date('2025-01-01T00:00:00Z') }
    }),
  }
}

describe('limpiar ramas', () => {
  it('reconoce qué se puede borrar sin perder nada', async () => {
    const gh = fakeGh()
    const result = await analyzeBranches(gh as unknown as GitHub, repo)
    const kind = Object.fromEntries(result.map((b) => [b.name, b.kind]))
    expect(kind).toEqual({
      main: 'default',
      protegida: 'protected',
      'con-pr-abierto': 'open-pr',
      squash: 'merged-pr',
      'squash-con-mas-commits': 'unmerged',
      contenida: 'contained',
      'sin-mergear': 'unmerged',
    })
    const borrables = result.filter((b) => DELETABLE.includes(b.kind)).map((b) => b.name)
    expect(borrables).toEqual(['contenida', 'squash'])
    // La rama principal, las protegidas y las de PRs abiertos ni se comparan.
    expect(gh.compare.mock.calls.map((c) => c[2]).sort()).toEqual(['contenida', 'sin-mergear', 'squash-con-mas-commits'])
  })

  it('si una comparación falla, esa rama queda como "sin revisar"', async () => {
    const gh = fakeGh()
    gh.compare.mockRejectedValue(new Error('boom'))
    const result = await analyzeBranches(gh as unknown as GitHub, repo)
    expect(result.find((b) => b.name === 'contenida')?.kind).toBe('unknown')
  })
})
