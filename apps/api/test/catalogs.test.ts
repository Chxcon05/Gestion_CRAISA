import { beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '../src/lib/prisma.ts'
import { leadInput, login, resetDb } from './helpers.ts'

let ctx: Awaited<ReturnType<typeof resetDb>>
let admin: Awaited<ReturnType<typeof login>>

beforeEach(async () => {
  ctx = await resetDb()
  admin = await login('admin@t.cr')
})

const createLead = async (over: Record<string, unknown> = {}) => {
  const res = await admin.post('/api/leads').send(leadInput({ businessLineId: ctx.agricola.id, assignedToId: ctx.ana.id, ...over }))
  if (res.status !== 201) throw new Error(`crear lead: ${res.status} ${JSON.stringify(res.body)}`)
}

const lastAudit = () => prisma.auditLog.findFirst({ orderBy: { createdAt: 'desc' } })

describe('lineas de negocio', () => {
  it('dice cual es la linea de los leads sin clasificar, si existe', async () => {
    expect((await admin.get('/api/catalogs')).body.unclassifiedLineId).toBeNull()
    const line = await prisma.businessLine.create({ data: { name: 'Sin clasificar' } })
    expect((await admin.get('/api/catalogs')).body.unclassifiedLineId).toBe(line.id)
  })

  it('crea, renombra y desactiva', async () => {
    const created = await admin.post('/api/catalogs/lines').send({ name: 'Construccion' })
    expect(created.status).toBe(201)
    const renamed = await admin.patch(`/api/catalogs/lines/${created.body.id}`).send({ name: 'Maquinaria pesada' })
    expect(renamed.body.name).toBe('Maquinaria pesada')
    const off = await admin.patch(`/api/catalogs/lines/${created.body.id}`).send({ active: false })
    expect(off.body).toMatchObject({ name: 'Maquinaria pesada', active: false })
  })

  it('rechaza renombrar con un nombre ya usado', async () => {
    const res = await admin.patch(`/api/catalogs/lines/${ctx.carga.id}`).send({ name: 'Agricola' })
    expect(res.status).toBe(409)
  })

  it('elimina una linea sin leads junto con sus productos', async () => {
    // Un lead de otra linea no debe bloquear el borrado.
    await createLead({ businessLineId: ctx.carga.id })
    const res = await admin.delete(`/api/catalogs/lines/${ctx.agricola.id}`)
    expect(res.status).toBe(204)
    expect(await prisma.businessLine.findUnique({ where: { id: ctx.agricola.id } })).toBeNull()
    expect(await prisma.product.count({ where: { businessLineId: ctx.agricola.id } })).toBe(0)
    expect(await lastAudit()).toMatchObject({ action: 'LINEA_ELIMINADA', detail: 'Agricola', userId: ctx.admin.id })
  })

  it('no elimina una linea con leads', async () => {
    await createLead()
    const res = await admin.delete(`/api/catalogs/lines/${ctx.agricola.id}`)
    expect(res.status).toBe(409)
    expect(res.body.error.message).toContain('1 lead')
    expect(await prisma.businessLine.findUnique({ where: { id: ctx.agricola.id } })).not.toBeNull()
  })

  it('responde 404 si la linea no existe', async () => {
    expect((await admin.delete('/api/catalogs/lines/no-existe')).status).toBe(404)
  })
})

describe('productos', () => {
  it('renombra un producto', async () => {
    const res = await admin.patch(`/api/catalogs/products/${ctx.tractor.id}`).send({ name: 'Tractor 4x4' })
    expect(res.status).toBe(200)
    expect(res.body.name).toBe('Tractor 4x4')
  })

  it('elimina un producto sin leads', async () => {
    const res = await admin.delete(`/api/catalogs/products/${ctx.tractor.id}`)
    expect(res.status).toBe(204)
    expect(await prisma.product.findUnique({ where: { id: ctx.tractor.id } })).toBeNull()
    expect(await lastAudit()).toMatchObject({ action: 'PRODUCTO_ELIMINADO', detail: 'Tractor (Agricola)' })
  })

  it('no elimina un producto con leads', async () => {
    await createLead({ productId: ctx.tractor.id })
    const res = await admin.delete(`/api/catalogs/products/${ctx.tractor.id}`)
    expect(res.status).toBe(409)
    expect(await prisma.product.findUnique({ where: { id: ctx.tractor.id } })).not.toBeNull()
  })
})

describe('permisos', () => {
  it('solo el admin modifica o elimina el catalogo', async () => {
    const ana = await login('ana@t.cr')
    expect((await ana.patch(`/api/catalogs/lines/${ctx.carga.id}`).send({ name: 'Otra' })).status).toBe(403)
    expect((await ana.delete(`/api/catalogs/lines/${ctx.carga.id}`)).status).toBe(403)
    expect((await ana.delete(`/api/catalogs/products/${ctx.tractor.id}`)).status).toBe(403)
  })
})
