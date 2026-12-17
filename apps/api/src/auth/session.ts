import type { NextFunction, Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import { SESSION_IDLE_MINUTES, type Role, type SessionUser } from '@craisa/shared'
import { env } from '../env.ts'
import { prisma } from '../lib/prisma.ts'
import { HttpError, forbidden } from '../lib/http.ts'

export const COOKIE = 'craisa_session'
const MAX_AGE_S = 8 * 60 * 60
// Dos minutos de margen: la web renueva como mucho una vez por minuto, y sin el margen el API cerraria
// la sesion antes de que termine la cuenta regresiva del aviso.
const IDLE_S = (SESSION_IDLE_MINUTES + 2) * 60

declare global {
  namespace Express {
    interface Request {
      /** Datos ya verificados de la cookie: start es el segundo (epoch) en que se ingreso. */
      session?: { start: number; version: number }
      user?: SessionUser
    }
  }
}

const nowSeconds = () => Math.floor(Date.now() / 1000)

// Vence por inactividad, y a las 8 horas del ingreso aunque se siga renovando.
export function setSession(res: Response, user: { id: string; sessionVersion: number }, start = nowSeconds()) {
  const exp = Math.min(nowSeconds() + IDLE_S, start + MAX_AGE_S)
  const token = jwt.sign({ sub: user.id, ver: user.sessionVersion, start, exp }, env.JWT_SECRET, { algorithm: 'HS256' })
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: (exp - nowSeconds()) * 1000,
    path: '/',
  })
}

// Conserva la version verificada en vez de releerla: si la contraseña cambia en ese instante, la cookie
// renovada queda invalida como las demas.
export function renewSession(req: Request, res: Response) {
  if (!req.user || !req.session) throw unauthenticated('Inicie sesion')
  setSession(res, { id: req.user.id, sessionVersion: req.session.version }, req.session.start)
}

export function clearSession(res: Response) {
  res.clearCookie(COOKIE, { path: '/' })
}

const unauthenticated = (msg: string) => new HttpError(401, 'UNAUTHENTICATED', msg)

// Se consulta el usuario en cada peticion para que desactivar o cambiar el rol surta efecto de inmediato.
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token: unknown = req.cookies?.[COOKIE]
  if (typeof token !== 'string') throw unauthenticated('Inicie sesion')
  let payload: { iat: number; start?: number; sub: string; ver?: number }
  try {
    // Algoritmo fijo: no se acepta un token que diga venir firmado con otro, como "none".
    payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] }) as typeof payload
  } catch {
    throw unauthenticated('La sesion expiro, ingrese de nuevo')
  }
  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: { id: true, name: true, email: true, role: true, department: true, active: true, sessionVersion: true },
  })
  if (!user || !user.active) throw unauthenticated('Usuario no autorizado')
  // Las cookies de antes de existir ver no lo traen: cuentan como version 0 para no cerrar sesiones al desplegar.
  if ((payload.ver ?? 0) !== user.sessionVersion) {
    throw unauthenticated('La contraseña cambio, ingrese de nuevo')
  }
  // Las cookies de antes del cierre por inactividad no traen start: cuentan desde que se firmaron.
  req.session = { start: payload.start ?? payload.iat, version: user.sessionVersion }
  req.user = { id: user.id, name: user.name, email: user.email, role: user.role, department: user.department }
  next()
}

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) throw forbidden()
    next()
  }

export function currentUser(req: Request): SessionUser {
  if (!req.user) throw unauthenticated('Inicie sesion')
  return req.user
}
