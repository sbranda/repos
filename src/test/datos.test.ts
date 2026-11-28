// Exportar a planilla (CSV), lista guardada para abrir al instante y estado de GitHub Actions.

import { describe, expect, it } from 'vitest'
import { reposCsv, toCsv } from '../csv'
import { clearCache, loadCache, saveCache } from '../cache'
import { ciFromRun } from '../ci'
import { makeRepo } from './fakeGitHub'
import type { WorkflowRun } from '../github'

describe('exportar CSV', () => {
  it('usa ";" y comillas cuando hace falta', () => {
    expect(toCsv(['A', 'B'], [['hola; chau', 'dijo "sí"']])).toBe('A;B\r\n"hola; chau";"dijo ""sí"""\r\n')
  })

  it('no deja que la planilla tome un texto como fórmula', () => {
    expect(toCsv(['A'], [['=HYPERLINK("x")']])).toBe('A\r\n"\'=HYPERLINK(""x"")"\r\n')
    expect(toCsv(['A'], [['-1'], ['@algo']])).toBe("A\r\n'-1\r\n'@algo\r\n")
  })

  it('escribe sí/no y deja vacío lo que falta', () => {
    expect(toCsv(['A', 'B', 'C'], [[true, false, null]])).toBe('A;B;C\r\nsí;no;\r\n')
  })

  it('arma una fila por repo con sus datos', () => {
    const r = makeRepo({ name: 'web', private: true, topics: ['a', 'b'], stargazers_count: 4 })
    const csv = reposCsv([r], { [r.id]: { kind: 'fail', pushed: null, checked: 0 } })
    const [head, row] = csv.trim().split('\r\n')
    expect(head.split(';')[0]).toBe('Nombre')
    const cols = row.split(';')
    expect(cols[0]).toBe('web')
    expect(cols[2]).toBe('privado')
    expect(cols[6]).toBe('a, b')
    expect(cols[7]).toBe('4')
    expect(cols[12]).toBe('Falló')
    expect(cols.at(-1)).toBe('https://github.com/seba/web')
  })
})

describe('lista guardada', () => {
  const user = { login: 'seba', name: 'Seba', avatar_url: 'a.png' }

  it('se guarda y se recupera igual', () => {
    const r = makeRepo({ name: 'web', topics: ['x'] })
    saveCache(user, [r], 123, true)
    const got = loadCache()
    expect(got?.user.login).toBe('seba')
    expect(got?.savedAt).toBe(123)
    expect(got?.repos[0]).toMatchObject({ id: r.id, name: 'web', topics: ['x'], permissions: { admin: true, push: true } })
  })

  it('si elegiste no recordar, dura solo mientras la pestaña está abierta', () => {
    saveCache(user, [], 1, false)
    expect(localStorage.getItem('repos:cache')).toBeNull()
    expect(sessionStorage.getItem('repos:cache')).not.toBeNull()
  })

  it('ignora datos rotos o de otra versión, y se borra al salir', () => {
    localStorage.setItem('repos:cache', '{roto')
    expect(loadCache()).toBeNull()
    localStorage.setItem('repos:cache', JSON.stringify({ v: 99, user, repos: [] }))
    expect(loadCache()).toBeNull()
    saveCache(user, [], 1, true)
    clearCache()
    expect(loadCache()).toBeNull()
  })
})

describe('estado de GitHub Actions', () => {
  const run = (status: string, conclusion: string | null) =>
    ({ id: 1, name: 'CI', html_url: 'u', status, conclusion, head_branch: 'main', created_at: 'hoy' }) as WorkflowRun

  it('traduce cada resultado', () => {
    expect(ciFromRun(null).kind).toBe('none')
    expect(ciFromRun(run('in_progress', null)).kind).toBe('running')
    expect(ciFromRun(run('completed', 'success')).kind).toBe('ok')
    expect(ciFromRun(run('completed', 'failure')).kind).toBe('fail')
    expect(ciFromRun(run('completed', 'timed_out')).kind).toBe('fail')
    expect(ciFromRun(run('completed', 'cancelled')).kind).toBe('other')
  })
})
