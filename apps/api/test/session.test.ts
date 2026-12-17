import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import request from 'supertest'
import { app, PASSWORD, resetDb } from './helpers.ts'

const MIN = 60_000
const START = new Date('2026-11-02T14:00:00Z').getTime()

beforeAll(resetDb)
afterEach(() => {
  vi.useRealTimers()
})

// La cookie se manda a mano: el agente de supertest la descartaria por su vencimiento y no se probaria el servidor.
const cookieOf = (res: request.Response) => String(res.headers['set-cookie']).split(';')[0]!
const at = (minutes: number) => vi.setSystemTime(START + minutes * MIN)
const me = (cookie: string) => request(app).get('/api/auth/me').set('Cookie', cookie)
const renew = (cookie: string) => request(app).post('/api/auth/renew').set('Cookie', cookie)

async function loginAtStart() {
  // Solo la fecha: con los temporizadores falsos se colgarian la BD y supertest.
  vi.useFakeTimers({ toFake: ['Date'] })
  at(0)
  return cookieOf(await request(app).post('/api/auth/login').send({ email: 'ana@t.cr', password: PASSWORD }))
}

describe('cierre de sesion por inactividad', () => {
  it('vence sin actividad aunque la campana siga consultando', async () => {
    const cookie = await loginAtStart()
    at(29)
    const poll = await request(app).get('/api/notifications').set('Cookie', cookie)
    expect(poll.status).toBe(200)
    expect(poll.headers['set-cookie']).toBeUndefined()
    at(33)
    expect((await me(cookie)).status).toBe(401)
    expect((await renew(cookie)).status).toBe(401)
  })

  it('la actividad la alarga', async () => {
    const cookie = await loginAtStart()
    at(25)
    const res = await renew(cookie)
    expect(res.status).toBe(204)
    at(50)
    expect((await me(cookieOf(res))).status).toBe(200)
  })

  it('a las 8 horas vence aunque haya actividad', async () => {
    let cookie = await loginAtStart()
    for (let m = 25; m < 8 * 60; m += 25) {
      at(m)
      const res = await renew(cookie)
      expect(res.status).toBe(204)
      cookie = cookieOf(res)
    }
    at(8 * 60 - 1)
    expect((await me(cookie)).status).toBe(200)
    at(8 * 60 + 1)
    expect((await me(cookie)).status).toBe(401)
  })
})
