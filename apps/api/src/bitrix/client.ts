import { env } from '../env.ts'

const TIMEOUT_MS = 10_000

export class BitrixError extends Error {
  constructor(
    message: string,
    /** Bitrix no tiene ese registro: lo borraron alla. */
    readonly notFound = false,
  ) {
    super(message)
  }
}

export const bitrixEnabled = () => Boolean(env.BITRIX_WEBHOOK_URL)

/**
 * Llama un metodo REST por el webhook entrante de Bitrix24. El error nombra solo el metodo: la URL del
 * webhook lleva la clave adentro y no debe terminar en los logs.
 */
export async function bitrixCall<T>(method: string, params: Record<string, unknown>, timeoutMs = TIMEOUT_MS): Promise<T> {
  const base = env.BITRIX_WEBHOOK_URL
  if (!base) throw new BitrixError('Bitrix24 no esta configurado')
  let res: Response
  try {
    res = await fetch(`${base.replace(/\/+$/, '')}/${method}.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (e) {
    throw new BitrixError(`${method}: ${e instanceof Error ? e.message : e}`)
  }
  const body = (await res.json().catch(() => ({}))) as { error?: string; error_description?: string; result?: T }
  if (!res.ok || body.error !== undefined) {
    const detail = body.error_description || body.error || `HTTP ${res.status}`
    throw new BitrixError(`${method}: ${detail}`, body.error === 'NOT_FOUND' || /not found/i.test(detail))
  }
  return body.result as T
}
