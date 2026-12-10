import { Router } from 'express'
import { hash } from 'bcryptjs'
import { userCreateSchema, userUpdateSchema } from '@craisa/shared'
import { prisma } from '../lib/prisma.ts'
import { HttpError, param, parse } from '../lib/http.ts'
import { audit } from '../lib/audit.ts'
import { currentUser } from '../auth/session.ts'
import { newResetToken } from '../auth/reset.ts'

export const usersRouter = Router()

const publicFields = {
  active: true,
  createdAt: true,
  department: true,
  email: true,
  id: true,
  name: true,
  pending: true,
  role: true,
  whatsapp: true,
} as const

// Las solicitudes van arriba: son lo unico de la pantalla que espera una accion del admin.
usersRouter.get('/', async (_req, res) => {
  res.json(await prisma.user.findMany({ orderBy: [{ pending: 'desc' }, { name: 'asc' }], select: publicFields }))
})

usersRouter.post('/', async (req, res) => {
  const { password, ...data } = parse(userCreateSchema, req.body)
  const user = await prisma.user.create({
    data: { ...data, passwordHash: await hash(password, 10) },
    select: publicFields,
  })
  await audit(currentUser(req).id, 'USUARIO_CREADO', `${user.email} (${user.role})`)
  res.status(201).json(user)
})

usersRouter.patch('/:id', async (req, res) => {
  const me = currentUser(req)
  const id = param(req, 'id')
  const { password, ...data } = parse(userUpdateSchema, req.body)
  // Evita que el ultimo administrador se bloquee a si mismo.
  if (id === me.id && (data.active === false || (data.role && data.role !== 'ADMIN'))) {
    throw new HttpError(400, 'SELF_LOCKOUT', 'No puede desactivarse ni quitarse el rol de administrador')
  }
  const before = await prisma.user.findUnique({ where: { id }, select: { pending: true } })
  // Activar una solicitud es aprobarla: deja de figurar como pendiente.
  const approving = Boolean(before?.pending && data.active)
  const user = await prisma.user.update({
    where: { id },
    data: {
      ...data,
      ...(password && { passwordHash: await hash(password, 10), sessionVersion: { increment: 1 } }),
      ...(approving && { pending: false }),
    },
    select: publicFields,
  })
  if (approving) await audit(me.id, 'USUARIO_APROBADO', user.email)
  else await audit(me.id, 'USUARIO_ACTUALIZADO', `${user.email}: ${Object.keys(req.body ?? {}).join(', ')}`)
  res.json(user)
})

// Devuelve el enlace una sola vez para que el admin lo mande; uno nuevo anula el anterior. El admin nunca
// conoce la clave: la escribe el propio usuario al abrir el enlace.
usersRouter.post('/:id/reset-link', async (req, res) => {
  const id = param(req, 'id')
  const user = await prisma.user.findUnique({ where: { id }, select: { active: true, email: true, pending: true } })
  if (!user) throw new HttpError(404, 'NOT_FOUND', 'Usuario no encontrado')
  if (user.pending) throw new HttpError(400, 'USER_PENDING', 'Apruebe la solicitud antes de generar el enlace')
  if (!user.active) throw new HttpError(400, 'USER_INACTIVE', 'Active la cuenta antes de generar el enlace')
  const { expiresAt, hash: resetTokenHash, token } = newResetToken()
  await prisma.user.update({ where: { id }, data: { resetTokenExpiresAt: expiresAt, resetTokenHash } })
  await audit(currentUser(req).id, 'ENLACE_CONTRASENA', user.email)
  res.status(201).json({ expiresAt, token })
})

// Sus leads no se borran: quedan sin responsable para que el admin los reparta, y la bitacora
// conserva lo que hizo aunque ya sin autor.
usersRouter.delete('/:id', async (req, res) => {
  const me = currentUser(req)
  const id = param(req, 'id')
  if (id === me.id) throw new HttpError(400, 'SELF_LOCKOUT', 'No puede eliminar su propio usuario')
  const user = await prisma.user.delete({ where: { id }, select: { email: true, role: true } })
  await audit(me.id, 'USUARIO_ELIMINADO', `${user.email} (${user.role})`)
  res.status(204).end()
})
