import { createHash, randomBytes } from 'node:crypto'

// Un dia: el admin lo manda por WhatsApp y el vendedor puede no verlo de inmediato, pero no queda abierto para siempre.
export const RESET_LINK_TTL_MS = 24 * 60 * 60 * 1000

// Se guarda solo el hash: quien lea la BD no puede usar un enlace vigente. SHA-256 basta (no bcrypt) porque el
// token son 32 bytes aleatorios, imposibles de adivinar por fuerza bruta, y asi se puede buscar por indice.
export const hashResetToken = (token: string) => createHash('sha256').update(token).digest('hex')

export function newResetToken(now = Date.now()) {
  const token = randomBytes(32).toString('base64url')
  return { expiresAt: new Date(now + RESET_LINK_TTL_MS), hash: hashResetToken(token), token }
}
