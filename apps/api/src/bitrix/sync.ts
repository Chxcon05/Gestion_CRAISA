import { CHANNEL_LABELS, type Channel } from '@craisa/shared'
import type { Prisma } from '@prisma/client'
import { env } from '../env.ts'
import { prisma } from '../lib/prisma.ts'
import { BitrixError, bitrixCall, bitrixEnabled } from './client.ts'

// Marca los leads que crea el CRM interno. El id interno (cuid) y no el codigo LEAD-AAAA-####: el codigo
// se repite entre la BD de desarrollo y la de produccion, y una prueba quedaria pegada a un lead real.
const ORIGINATOR = 'crm-craisa'

// Mas que el peor envio (varias llamadas de 10 s): un reclamo vencido es de un proceso que murio a medias.
const LEASE_MS = 5 * 60 * 1000

// La consulta de cierre corre mientras el canal espera su respuesta: no puede tardar lo que un alta.
const CLOSED_CHECK_TIMEOUT_MS = 4000

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Origen de Bitrix del canal, segun BITRIX_SOURCES ("WHATSAPP=WEB,CORREO=EMAIL"). */
function sourceFor(channel: Channel) {
  for (const pair of (env.BITRIX_SOURCES ?? '').split(',')) {
    const [key, value] = pair.split('=').map((s) => s.trim())
    if (key === channel && value) return value
  }
  return undefined
}

// COMMENTS de Bitrix se muestra como HTML: sin escapar, un "<" del cliente romperia la ficha.
const toHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')

type LeadRow = NonNullable<Awaited<ReturnType<typeof loadLead>>>

function loadLead(id: string) {
  return prisma.lead.findUnique({
    where: { id },
    select: {
      bitrixId: true,
      channel: true,
      code: true,
      company: true,
      contactName: true,
      description: true,
      email: true,
      id: true,
      phone: true,
    },
  })
}

function leadFields(lead: LeadRow) {
  const label = CHANNEL_LABELS[lead.channel]
  return {
    ASSIGNED_BY_ID: env.BITRIX_ASSIGNED_ID,
    COMMENTS: toHtml(`${lead.description}\n\nCodigo en el CRM interno: ${lead.code}`),
    COMPANY_TITLE: lead.company ?? undefined,
    EMAIL: lead.email ? [{ VALUE: lead.email, VALUE_TYPE: 'WORK' }] : undefined,
    NAME: lead.contactName,
    OPENED: 'Y',
    ORIGINATOR_ID: ORIGINATOR,
    ORIGIN_ID: lead.id,
    PHONE: lead.phone ? [{ VALUE: lead.phone, VALUE_TYPE: 'WORK' }] : undefined,
    SOURCE_DESCRIPTION: label,
    SOURCE_ID: sourceFor(lead.channel),
    STATUS_ID: env.BITRIX_STATUS_ID,
    TITLE: `${label}: ${lead.contactName}`,
  }
}

// Antes de crear se busca: si un intento anterior lo creo pero no alcanzo a responder, no se duplica.
async function createInBitrix(lead: LeadRow) {
  const found = await bitrixCall<{ ID: string }[]>('crm.lead.list', {
    filter: { ORIGINATOR_ID: ORIGINATOR, ORIGIN_ID: lead.id },
    select: ['ID'],
  })
  if (found[0]) return Number(found[0].ID)
  return Number(await bitrixCall<number>('crm.lead.add', { fields: leadFields(lead), params: { REGISTER_SONET_EVENT: 'Y' } }))
}

/**
 * Un solo envio a la vez por lead, para el alta y para los comentarios: asi salen una vez y en orden.
 * El pendiente sigue marcado hasta que Bitrix confirma; si el proceso muere, el reclamo vence y se retoma.
 */
async function withClaim(leadId: string, where: Prisma.LeadWhereInput, work: () => Promise<void>) {
  const expired = new Date(Date.now() - LEASE_MS)
  const claimed = await prisma.lead.updateMany({
    where: { ...where, id: leadId, OR: [{ bitrixClaimedAt: null }, { bitrixClaimedAt: { lt: expired } }] },
    data: { bitrixClaimedAt: new Date() },
  })
  if (claimed.count === 0) return false
  try {
    await work()
  } finally {
    await prisma.lead.updateMany({ where: { id: leadId }, data: { bitrixClaimedAt: null } })
  }
  return true
}

/** Crea en Bitrix un lead pendiente y despues copia sus mensajes. */
export function pushLead(leadId: string) {
  return withClaim(leadId, { bitrixPending: true }, async () => {
    const lead = await loadLead(leadId)
    if (!lead) return
    let bitrixId: number
    try {
      bitrixId = await createInBitrix(lead)
    } catch (e) {
      console.error(`No se pudo crear ${lead.code} en Bitrix24: ${errorText(e)}`)
      return
    }
    await prisma.lead.updateMany({ where: { id: leadId }, data: { bitrixId, bitrixPending: false } })
    await sendMessages({ ...lead, bitrixId })
  })
}

/** Copia como comentarios los mensajes pendientes de un lead que ya esta en Bitrix. */
export async function pushMessages(leadId: string) {
  await withClaim(leadId, { bitrixId: { not: null } }, async () => {
    const lead = await loadLead(leadId)
    if (lead?.bitrixId) await sendMessages({ ...lead, bitrixId: lead.bitrixId })
  })
}

async function sendMessages(lead: { bitrixId: number; channel: Channel; code: string; id: string }) {
  const pending = await prisma.interaction.findMany({
    where: { leadId: lead.id, bitrixPending: true },
    orderBy: { createdAt: 'asc' },
    select: { content: true, id: true },
  })
  for (const message of pending) {
    try {
      await bitrixCall('crm.timeline.comment.add', {
        fields: {
          COMMENT: `Cliente escribio por ${CHANNEL_LABELS[lead.channel]}:\n${message.content}`,
          ENTITY_ID: lead.bitrixId,
          ENTITY_TYPE: 'lead',
        },
      })
    } catch (e) {
      if (e instanceof BitrixError && e.notFound) {
        // Lo borraron en Bitrix: reintentar no sirve. El siguiente mensaje del cliente abre otro lead.
        await prisma.interaction.updateMany({ where: { leadId: lead.id, bitrixPending: true }, data: { bitrixPending: false } })
        console.error(`${lead.code} ya no existe en Bitrix24: sus mensajes no se copian`)
        return
      }
      // Se corta aqui y no se sigue con el siguiente: los comentarios tienen que quedar en el orden en que llegaron.
      console.error(`No se pudo comentar en Bitrix24 el mensaje de ${lead.code}: ${errorText(e)}`)
      return
    }
    await prisma.interaction.updateMany({ where: { id: message.id }, data: { bitrixPending: false } })
  }
}

/**
 * Cerrado en Bitrix (convertido o descartado) o borrado alla: el siguiente mensaje del cliente abre otro
 * lead. Si Bitrix no responde se toma como abierto: abrir un lead de mas es peor que agrupar en el mismo.
 */
export async function isClosedInBitrix(bitrixId: number) {
  try {
    const lead = await bitrixCall<{ STATUS_SEMANTIC_ID?: string }>('crm.lead.get', { id: bitrixId }, CLOSED_CHECK_TIMEOUT_MS)
    return lead.STATUS_SEMANTIC_ID === 'S' || lead.STATUS_SEMANTIC_ID === 'F'
  } catch (e) {
    if (e instanceof BitrixError && e.notFound) return true
    console.error(`No se pudo consultar el lead ${bitrixId} en Bitrix24: ${errorText(e)}`)
    return false
  }
}

let running = false

/** Reintenta lo que no pudo salir: primero los leads, despues los mensajes de los que ya estan alla. */
export async function pushPending() {
  if (running || !bitrixEnabled()) return
  running = true
  try {
    const leads = await prisma.lead.findMany({ where: { bitrixPending: true }, orderBy: { createdAt: 'asc' }, select: { id: true } })
    for (const { id } of leads) await pushLead(id)
    const messages = await prisma.interaction.findMany({
      where: { bitrixPending: true, lead: { bitrixId: { not: null } } },
      distinct: ['leadId'],
      select: { leadId: true },
    })
    for (const { leadId } of messages) await pushMessages(leadId)
  } finally {
    running = false
  }
}

export function startBitrixSync() {
  if (!bitrixEnabled()) return false
  const tick = () => {
    pushPending().catch((e: unknown) => console.error(`Fallo el reintento de Bitrix24: ${errorText(e)}`))
  }
  setTimeout(tick, 5000).unref()
  setInterval(tick, env.BITRIX_SYNC_SECONDS * 1000).unref()
  return true
}
