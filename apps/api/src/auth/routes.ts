import { Router } from 'express'
import { compare, hash, hashSync } from 'bcryptjs'
import { rateLimit } from 'express-rate-limit'
import { loginSchema, passwordResetSchema, registerSchema } from '@craisa/shared'
import { env } from '../env.ts'
import { prisma } from '../lib/prisma.ts'
import { HttpError, parse } from '../lib/http.ts'
import { audit } from '../lib/audit.ts'
import { clearSession, currentUser, renewSession, requireAuth, setSession } from './session.ts'
import { hashResetToken } from './reset.ts'

export const authRouter = Router()

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  // Solo cuentan los intentos fallidos, y en desarrollo no se limita: el contador vive en memoria y bloqueaba las pruebas manuales.
  skipSuccessfulRequests: true,
  skip: () => env.NODE_ENV !== 'production',
  message: { error: { code: 'RATE_LIMIT', message: 'Demasiados intentos, espere unos minutos' } },
})

// Mas estricto que el login: cada intento crea un registro, y una persona real no pide acceso cinco veces en una hora.
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  skip: () => env.NODE_ENV !== 'production',
  message: { error: { code: 'RATE_LIMIT', message: 'Demasiadas solicitudes, intente mas tarde' } },
})

// Hash fijo para comparar aunque el correo no exista: el tiempo de respuesta no revela que cuentas hay.
const DUMMY_HASH = hashSync('no-existe', 10)

authRouter.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = parse(loginSchema, req.body)
  const user = await prisma.user.findUnique({ where: { email } })
  const ok = await compare(password, user?.passwordHash ?? DUMMY_HASH)
  if (!user || !ok) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos')
  // Solo se distingue con la clave correcta: quien no la tiene recibe el mismo 401 y no averigua que cuentas hay.
  if (user.pending) {
    throw new HttpError(403, 'PENDING_APPROVAL', 'Su cuenta espera la aprobacion de un administrador')
  }
  if (!user.active) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos')
  setSession(res, user)
  await audit(user.id, 'LOGIN')
  res.json({ id: user.id, name: user.name, email: user.email, role: user.role, department: user.department })
})

// La cuenta nace desactivada y sin sesion: no entra ni recibe leads hasta que un admin la aprueba en Usuarios.
authRouter.post('/register', registerLimiter, async (req, res) => {
  const { password, ...data } = parse(registerSchema, req.body)
  // El 409 generico de P2002 ("Ya existe un registro") no le dice al vendedor que hacer; el P2002 queda para la carrera.
  if (await prisma.user.findUnique({ where: { email: data.email }, select: { id: true } })) {
    throw new HttpError(409, 'CONFLICT', 'Ya existe una cuenta con ese correo: inicie sesion o consulte al administrador')
  }
  const user = await prisma.user.create({
    data: { ...data, active: false, passwordHash: await hash(password, 10), pending: true, role: 'VENDEDOR' },
    select: { email: true, id: true },
  })
  await audit(user.id, 'REGISTRO_SOLICITADO', user.email)
  res.status(201).json({ email: user.email })
})

const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skip: () => env.NODE_ENV !== 'production',
  message: { error: { code: 'RATE_LIMIT', message: 'Demasiados intentos, espere unos minutos' } },
})

const invalidLink = () =>
  new HttpError(400, 'INVALID_RESET_LINK', 'El enlace no es valido o ya vencio. Pida uno nuevo al administrador')

// No abre sesion: la persona entra con la clave nueva, y asi confirma que la escribio bien.
authRouter.post('/reset', resetLimiter, async (req, res) => {
  const { token, password } = parse(passwordResetSchema, req.body)
  const tokenHash = hashResetToken(token)
  const user = await prisma.user.findUnique({ where: { resetTokenHash: tokenHash } })
  if (!user || !user.active || user.pending) throw invalidLink()
  // El where repite hash y vencimiento: si dos pestanas usan el mismo enlace a la vez, solo una lo consume.
  const { count } = await prisma.user.updateMany({
    where: { id: user.id, resetTokenExpiresAt: { gt: new Date() }, resetTokenHash: tokenHash },
    data: {
      passwordHash: await hash(password, 10),
      resetTokenExpiresAt: null,
      resetTokenHash: null,
      sessionVersion: { increment: 1 },
    },
  })
  if (count === 0) throw invalidLink()
  await audit(user.id, 'CONTRASENA_RESTABLECIDA', user.email)
  res.status(204).end()
})

authRouter.post('/logout', (_req, res) => {
  clearSession(res)
  res.status(204).end()
})

// La web lo llama solo cuando la persona usa el sistema. Alargarla en cada peticion no serviria: la campana
// consulta cada minuto aunque no haya nadie.
authRouter.post('/renew', requireAuth, (req, res) => {
  renewSession(req, res)
  res.status(204).end()
})

authRouter.get('/me', requireAuth, (req, res) => {
  res.json(currentUser(req))
})
