import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { env } from '../src/env.ts'
import { pushLead, pushPending } from '../src/bitrix/sync.ts'
import { ingestLead, type InboundLead } from '../src/ingest/service.ts'
import { prisma } from '../src/lib/prisma.ts'
import { app, resetDb } from './helpers.ts'

const KEY = 'clave-de-ingreso-solo-para-pruebas-0123456789'
const WEBHOOK = 'https://craisa.test/rest/1/clave-de-prueba'

interface Call {
  method: string
  params: Record<string, any>
}

type Route = unknown | Error | ((params: Record<string, any>) => unknown)

/** Bitrix simulado: responde por metodo REST y guarda cada llamada en orden. */
function fakeBitrix(routes: Record<string, Route> = {}) {
  const calls: Call[] = []
  const table: Record<string, Route> = {
    'crm.lead.add': 501,
    'crm.lead.get': { ID: '501', STATUS_SEMANTIC_ID: 'P' },
    'crm.lead.list': [],
    'crm.timeline.comment.add': 9001,
    ...routes,
  }
  const spy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input)
    const method = url.slice(url.lastIndexOf('/') + 1).replace(/\.json$/, '')
    const params = JSON.parse(String(init?.body ?? '{}'))
    calls.push({ method, params })
    let route = table[method]
    if (typeof route === 'function') route = await (route as (p: Record<string, any>) => unknown)(params)
    if (route instanceof Error) throw route
    if (route && typeof route === 'object' && 'error' in route) return Response.json(route, { status: 400 })
    return Response.json({ result: route })
  })
  return { calls, spy, set: (method: string, route: Route) => (table[method] = route) }
}

const whatsapp = (ref: string, message: string): InboundLead => ({
  channel: 'WHATSAPP',
  contactName: 'Juan Perez',
  externalRef: `whatsapp:${ref}`,
  message,
  phone: '+506 8888-7777',
})

const methods = (calls: Call[]) => calls.map((c) => c.method)

/** Una respuesta de Bitrix que no llega hasta abrir la compuerta. */
function gate<T>(value: T) {
  let open!: () => void
  const opened = new Promise<void>((resolve) => (open = resolve))
  return { open, route: async () => (await opened, value) }
}

// El envio a Bitrix corre aparte de la captura: las pruebas esperan a que termine.
const leadOf = (code: string) => prisma.lead.findUniqueOrThrow({ where: { code } })
const until = (check: () => Promise<void> | void) => vi.waitFor(check, { timeout: 3000, interval: 20 })
const sentLead = (code: string, bitrixId: number) =>
  until(async () => expect(await leadOf(code)).toMatchObject({ bitrixClaimedAt: null, bitrixId, bitrixPending: false }))
const noPendingMessages = () => until(async () => expect(await prisma.interaction.count({ where: { bitrixPending: true } })).toBe(0))
// Quieto: ningun envio en curso y Bitrix sin llamadas nuevas entre dos revisiones (el envio arranca despues
// de que la captura responde, asi que "sin reclamo" solo no alcanza).
async function idle() {
  let last = -1
  await vi.waitFor(
    async () => {
      const count = vi.mocked(fetch).mock.calls.length
      const claimed = await prisma.lead.count({ where: { bitrixClaimedAt: { not: null } } })
      const stable = count === last
      last = count
      expect(stable && claimed === 0).toBe(true)
    },
    { timeout: 3000, interval: 100 },
  )
}

beforeEach(async () => {
  await resetDb()
  env.BITRIX_WEBHOOK_URL = WEBHOOK
  env.INGEST_WEB_SECRET = KEY
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

// env es compartido entre archivos de prueba: se deja como estaba para no contaminar a los demas.
afterEach(() => {
  env.BITRIX_ASSIGNED_ID = undefined
  env.BITRIX_SOURCES = undefined
  env.BITRIX_STATUS_ID = 'NEW'
  env.BITRIX_WEBHOOK_URL = undefined
  env.INGEST_WEB_SECRET = undefined
  vi.restoreAllMocks()
})

describe('alta en Bitrix24', () => {
  it('crea el lead con sus datos, la etapa, el origen del canal y el codigo interno', async () => {
    env.BITRIX_ASSIGNED_ID = 7
    env.BITRIX_SOURCES = 'SITIO_WEB=WEB, WHATSAPP=12'
    env.BITRIX_STATUS_ID = 'NEW'
    const { calls } = fakeBitrix()
    const res = await request(app)
      .post('/api/ingest/web')
      .set('X-Ingest-Key', KEY)
      .send({ contactName: 'Ana Mora', company: 'Finca <Sol>', email: 'ana@finca.cr', phone: '88887777', message: 'Cotizar\nun tractor', website: '' })
    expect(res.status).toBe(201)
    await sentLead(res.body.code, 501)

    const add = calls.find((c) => c.method === 'crm.lead.add')!
    const lead = await leadOf(res.body.code)
    expect(add.params.fields).toEqual({
      ASSIGNED_BY_ID: 7,
      COMMENTS: `Cotizar<br>un tractor<br><br>Codigo en el CRM interno: ${res.body.code}`,
      COMPANY_TITLE: 'Finca <Sol>',
      EMAIL: [{ VALUE: 'ana@finca.cr', VALUE_TYPE: 'WORK' }],
      NAME: 'Ana Mora',
      OPENED: 'Y',
      ORIGINATOR_ID: 'crm-craisa',
      ORIGIN_ID: lead.id,
      PHONE: [{ VALUE: '88887777', VALUE_TYPE: 'WORK' }],
      SOURCE_DESCRIPTION: 'Sitio web',
      SOURCE_ID: 'WEB',
      STATUS_ID: 'NEW',
      TITLE: 'Sitio web: Ana Mora',
    })
  })

  it('escapa el HTML de la consulta para que Bitrix no lo interprete', async () => {
    const { calls } = fakeBitrix()
    await sentLead(await ingestLead({ ...whatsapp('A1', 'Hola <b>urgente</b> & "ya"') }), 501)
    expect(calls.find((c) => c.method === 'crm.lead.add')!.params.fields.COMMENTS).toMatch(
      /^Hola &lt;b&gt;urgente&lt;\/b&gt; &amp; "ya"<br>/,
    )
  })

  it('sin webhook configurado no llama a Bitrix ni deja nada pendiente', async () => {
    env.BITRIX_WEBHOOK_URL = undefined
    const { spy } = fakeBitrix()
    const code = await ingestLead(whatsapp('A1', 'Hola'))
    await ingestLead(whatsapp('A2', 'Sigo aqui'))
    await pushPending()
    expect(spy).not.toHaveBeenCalled()
    const lead = await prisma.lead.findUniqueOrThrow({ where: { code }, include: { interactions: true } })
    expect(lead.bitrixPending).toBe(false)
    expect(lead.interactions.every((i) => !i.bitrixPending)).toBe(true)
  })

  it('los leads creados antes de configurar Bitrix no se envian, ni sus mensajes nuevos', async () => {
    env.BITRIX_WEBHOOK_URL = undefined
    const code = await ingestLead(whatsapp('A1', 'Hola'))
    env.BITRIX_WEBHOOK_URL = WEBHOOK
    const { spy } = fakeBitrix()
    await ingestLead(whatsapp('A2', 'Sigo aqui'))
    await pushPending()
    expect(spy).not.toHaveBeenCalled()
    expect(await prisma.lead.count()).toBe(1)
    expect((await prisma.lead.findUniqueOrThrow({ where: { code } })).bitrixId).toBeNull()
  })
})

describe('mensajes repetidos', () => {
  it('el mismo cliente vuelve a escribir: va como comentario a su lead de Bitrix', async () => {
    const { calls } = fakeBitrix()
    const first = await ingestLead(whatsapp('A1', 'Hola'))
    await sentLead(first, 501)
    const second = await ingestLead(whatsapp('A2', 'Cuanto cuesta el tractor?'))
    expect(second).toBe(first)
    await noPendingMessages()
    await idle()
    expect(methods(calls)).toEqual(['crm.lead.list', 'crm.lead.add', 'crm.lead.get', 'crm.timeline.comment.add'])
    expect(calls.at(-1)!.params.fields).toEqual({
      COMMENT: 'Cliente escribio por WhatsApp:\nCuanto cuesta el tractor?',
      ENTITY_ID: 501,
      ENTITY_TYPE: 'lead',
    })
  })

  it('el segundo mensaje que llega mientras se crea el lead en Bitrix tambien se copia', async () => {
    const slow = gate(501)
    const { calls } = fakeBitrix({ 'crm.lead.add': slow.route })
    const code = await ingestLead(whatsapp('A1', 'Hola'))
    await until(() => expect(methods(calls)).toContain('crm.lead.add'))
    await ingestLead(whatsapp('A2', 'Quiero cotizar un tractor'))
    slow.open()
    await sentLead(code, 501)
    await pushPending()
    await noPendingMessages()
    expect(calls.filter((c) => c.method === 'crm.timeline.comment.add').map((c) => c.params.fields.COMMENT)).toEqual([
      'Cliente escribio por WhatsApp:\nQuiero cotizar un tractor',
    ])
  })

  it('un lead cerrado en Bitrix hace que el siguiente mensaje abra otro', async () => {
    const { calls, set } = fakeBitrix()
    const first = await ingestLead(whatsapp('A1', 'Hola'))
    await sentLead(first, 501)
    set('crm.lead.get', { ID: '501', STATUS_SEMANTIC_ID: 'F' })
    set('crm.lead.add', 502)
    const second = await ingestLead(whatsapp('A2', 'Hola de nuevo'))
    expect(second).not.toBe(first)
    await sentLead(second, 502)
    expect(methods(calls).filter((m) => m === 'crm.lead.add')).toHaveLength(2)
  })

  it('un lead borrado en Bitrix deja de recibir mensajes y el siguiente abre otro', async () => {
    const notFound = { error: '', error_description: 'Not found' }
    const { set } = fakeBitrix()
    const first = await ingestLead(whatsapp('A1', 'Hola'))
    await sentLead(first, 501)
    set('crm.timeline.comment.add', notFound)
    await ingestLead(whatsapp('A2', 'Sigo aqui'))
    await noPendingMessages()
    set('crm.lead.get', notFound)
    set('crm.lead.add', 502)
    const third = await ingestLead(whatsapp('A3', 'Hola?'))
    expect(third).not.toBe(first)
    await sentLead(third, 502)
  })

  it('si no se puede consultar Bitrix, el mensaje se agrupa en el lead abierto', async () => {
    const { set } = fakeBitrix()
    const first = await ingestLead(whatsapp('A1', 'Hola'))
    await sentLead(first, 501)
    set('crm.lead.get', new Error('Bitrix caido'))
    set('crm.timeline.comment.add', new Error('Bitrix caido'))
    const second = await ingestLead(whatsapp('A2', 'Sigo aqui'))
    expect(second).toBe(first)
    await idle()
    expect(await prisma.interaction.count({ where: { bitrixPending: true } })).toBe(1)
  })
})

describe('fallas y reintentos', () => {
  it('si Bitrix falla, el lead entra igual y se crea alla en el reintento', async () => {
    const { set } = fakeBitrix({ 'crm.lead.add': { error: 'QUERY_LIMIT_EXCEEDED', error_description: 'Too many requests' } })
    const code = await ingestLead(whatsapp('A1', 'Hola'))
    await idle()
    expect(await leadOf(code)).toMatchObject({ bitrixId: null, bitrixPending: true })
    expect(console.error).toHaveBeenCalledWith(expect.stringContaining('Too many requests'))

    set('crm.lead.add', 501)
    await pushPending()
    await sentLead(code, 501)
  })

  it('la captura no espera a Bitrix: responde aunque Bitrix tarde', async () => {
    const slow = gate(501)
    fakeBitrix({ 'crm.lead.add': slow.route })
    const result = await Promise.race([ingestLead(whatsapp('A1', 'Hola')), new Promise((r) => setTimeout(() => r('espero'), 1500))])
    expect(result).toMatch(/^LEAD-/)
    slow.open()
    await sentLead(String(result), 501)
  })

  it('un envio que quedo a medias (proceso caido) se retoma cuando vence, no antes', async () => {
    const { calls, set } = fakeBitrix({ 'crm.lead.add': new Error('Bitrix caido') })
    const code = await ingestLead(whatsapp('A1', 'Hola'))
    await idle()
    set('crm.lead.add', 501)
    calls.length = 0
    await prisma.lead.update({ where: { code }, data: { bitrixClaimedAt: new Date() } })
    await pushPending()
    expect(calls).toHaveLength(0)
    await prisma.lead.update({ where: { code }, data: { bitrixClaimedAt: new Date(Date.now() - 60 * 60 * 1000) } })
    await pushPending()
    await sentLead(code, 501)
  })

  it('un reintento no duplica el lead si Bitrix lo habia creado aunque no respondio', async () => {
    const { calls, set } = fakeBitrix({ 'crm.lead.add': new Error('timeout') })
    const code = await ingestLead(whatsapp('A1', 'Hola'))
    await idle()
    const { id } = await leadOf(code)
    set('crm.lead.list', (p: Record<string, any>) => (p.filter.ORIGIN_ID === id ? [{ ID: '501' }] : []))
    set('crm.lead.add', 999)
    await pushPending()
    await sentLead(code, 501)
    expect(methods(calls).filter((m) => m === 'crm.lead.add')).toHaveLength(1)
    expect(calls.at(-1)!.params).toMatchObject({ filter: { ORIGINATOR_ID: 'crm-craisa', ORIGIN_ID: id } })
  })

  it('los mensajes que llegan antes del alta salen despues, en orden', async () => {
    const { calls, set } = fakeBitrix({ 'crm.lead.add': new Error('Bitrix caido') })
    await ingestLead(whatsapp('A1', 'Hola'))
    await idle()
    await ingestLead(whatsapp('A2', 'Primero'))
    await ingestLead(whatsapp('A3', 'Segundo'))
    await idle()
    calls.length = 0
    set('crm.lead.add', 501)
    await pushPending()
    await noPendingMessages()
    expect(methods(calls)).toEqual(['crm.lead.list', 'crm.lead.add', 'crm.timeline.comment.add', 'crm.timeline.comment.add'])
    expect(calls.slice(2).map((c) => c.params.fields.COMMENT)).toEqual([
      'Cliente escribio por WhatsApp:\nPrimero',
      'Cliente escribio por WhatsApp:\nSegundo',
    ])
  })

  it('dos envios a la vez del mismo lead crean uno solo en Bitrix', async () => {
    const { calls, set } = fakeBitrix({ 'crm.lead.add': new Error('Bitrix caido') })
    const code = await ingestLead(whatsapp('A1', 'Hola'))
    await idle()
    calls.length = 0
    set('crm.lead.add', 501)
    const { id } = await leadOf(code)
    await Promise.all([pushLead(id), pushLead(id), pushPending()])
    expect(methods(calls).filter((m) => m === 'crm.lead.add')).toHaveLength(1)
  })

  it('acepta el webhook con o sin barra final', async () => {
    env.BITRIX_WEBHOOK_URL = `${WEBHOOK}/`
    const { spy } = fakeBitrix()
    await sentLead(await ingestLead(whatsapp('A1', 'Hola')), 501)
    expect(String(spy.mock.calls.at(-1)![0])).toBe(`${WEBHOOK}/crm.lead.add.json`)
  })
})
