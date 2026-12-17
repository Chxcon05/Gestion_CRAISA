import { SESSION_IDLE_MINUTES } from '@craisa/shared'
import { api } from './api'

export const IDLE_MS = SESSION_IDLE_MINUTES * 60_000
const KEY = 'ultima-actividad'
const RENEW_EVERY_MS = 60_000

// En localStorage para que trabajar en una pestana mantenga abiertas las demas; la copia en memoria
// cubre los navegadores que lo bloquean.
let memory: number | null = null

function read() {
  try {
    return Number(localStorage.getItem(KEY)) || memory
  } catch {
    return memory
  }
}

export function markActivity() {
  memory = Date.now()
  try {
    localStorage.setItem(KEY, String(memory))
  } catch {
    // Sin localStorage cada pestana lleva su propia cuenta.
  }
}

// Al salir a mano se olvida: si no, el siguiente ingreso diria que la sesion se cerro por inactividad.
function forgetActivity() {
  memory = null
  try {
    localStorage.removeItem(KEY)
  } catch {
    // Nada que borrar.
  }
}

export function idleMs() {
  const last = read()
  return last === null ? 0 : Date.now() - last
}

export const isIdle = () => idleMs() >= IDLE_MS

let lastRenew = 0
let renewing: Promise<unknown> = Promise.resolve()

/** Alarga la cookie. Se limita a una vez por minuto: la actividad llega con cada movimiento del mouse. */
export function renewSession(force = false) {
  if (!force && Date.now() - lastRenew < RENEW_EVERY_MS) return
  lastRenew = Date.now()
  renewing = api('/auth/renew', { method: 'POST' }).catch(() => {})
}

/** Espera la renovacion en curso: si respondiera despues de la salida, dejaria la sesion abierta otra vez. */
export async function endSession() {
  await renewing
  await api('/auth/logout', { method: 'POST' }).catch(() => {})
}

export async function logout() {
  await endSession()
  forgetActivity()
}
