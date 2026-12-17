import { Router } from 'express'
import { catalogItemSchema, productSchema, type Catalogs } from '@craisa/shared'
import { env } from '../env.ts'
import { prisma } from '../lib/prisma.ts'
import { audit } from '../lib/audit.ts'
import { HttpError, param, parse } from '../lib/http.ts'
import { currentUser, requireRole } from '../auth/session.ts'

export const catalogsRouter = Router()

// Un solo endpoint alimenta todos los selects del formulario y de los filtros.
catalogsRouter.get('/', async (_req, res) => {
  const [lines, products, users] = await Promise.all([
    prisma.businessLine.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true, active: true } }),
    prisma.product.findMany({
      orderBy: { name: 'asc' },
      select: { id: true, name: true, active: true, businessLineId: true },
    }),
    prisma.user.findMany({
      where: { active: true },
      orderBy: { name: 'asc' },
      select: { department: true, id: true, name: true, role: true },
    }),
  ])
  const unclassifiedLineId = lines.find((l) => l.name === env.INGEST_BUSINESS_LINE)?.id ?? null
  const body: Catalogs = { lines, products, unclassifiedLineId, users }
  res.json(body)
})

const adminOnly = requireRole('ADMIN')

// Borrar algo con leads les quitaria la linea o el producto en silencio y cambiaria los reportes
// historicos; para sacarlo de la lista ya existe desactivar.
const inUse = (what: string, leads: number, lo: 'la' | 'lo') =>
  new HttpError(
    409,
    'IN_USE',
    `${what} tiene ${leads} ${leads === 1 ? 'lead' : 'leads'}: desactive${lo} en lugar de eliminar${lo} para no perder ese dato`,
  )

catalogsRouter.post('/lines', adminOnly, async (req, res) => {
  res.status(201).json(await prisma.businessLine.create({ data: parse(catalogItemSchema, req.body) }))
})

catalogsRouter.patch('/lines/:id', adminOnly, async (req, res) => {
  const data = parse(catalogItemSchema.partial(), req.body)
  res.json(await prisma.businessLine.update({ where: { id: param(req, 'id') }, data }))
})

// Sus productos se van con ella: sin leads en la linea, ninguno de ellos puede estar en uso.
catalogsRouter.delete('/lines/:id', adminOnly, async (req, res) => {
  const id = param(req, 'id')
  const leads = await prisma.lead.count({ where: { businessLineId: id } })
  if (leads > 0) throw inUse('La linea', leads, 'la')
  const [, line] = await prisma.$transaction([
    prisma.product.deleteMany({ where: { businessLineId: id } }),
    prisma.businessLine.delete({ where: { id }, select: { name: true } }),
  ])
  await audit(currentUser(req).id, 'LINEA_ELIMINADA', line.name)
  res.status(204).end()
})

catalogsRouter.post('/products', adminOnly, async (req, res) => {
  res.status(201).json(await prisma.product.create({ data: parse(productSchema, req.body) }))
})

catalogsRouter.patch('/products/:id', adminOnly, async (req, res) => {
  const data = parse(productSchema.partial(), req.body)
  res.json(await prisma.product.update({ where: { id: param(req, 'id') }, data }))
})

catalogsRouter.delete('/products/:id', adminOnly, async (req, res) => {
  const id = param(req, 'id')
  const leads = await prisma.lead.count({ where: { productId: id } })
  if (leads > 0) throw inUse('El producto', leads, 'lo')
  const product = await prisma.product.delete({
    where: { id },
    select: { name: true, businessLine: { select: { name: true } } },
  })
  await audit(currentUser(req).id, 'PRODUCTO_ELIMINADO', `${product.name} (${product.businessLine.name})`)
  res.status(204).end()
})
