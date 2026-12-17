import type { Prisma } from '@prisma/client'
import {
  INTEREST_OPTIONAL_STATUSES,
  LEAD_STATUSES,
  NO_ACTION_STATUSES,
  NOTE_IMAGE_MAX_BYTES,
  STATUS_LABELS,
  interestErrors,
  noActionMessage,
  type LeadCreate,
  type LeadFilters,
  type LeadListResponse,
  type LeadStatus,
  type LeadUpdate,
  type NoteInput,
  type SessionUser,
  type StatusChange,
} from '@craisa/shared'
import { env } from '../env.ts'
import { prisma } from '../lib/prisma.ts'
import { HttpError, forbidden, notFound } from '../lib/http.ts'
import { toDate } from '../lib/dates.ts'
import { audit } from '../lib/audit.ts'
import { notify } from '../notifications/service.ts'
import { notifyAssignment } from '../notifications/whatsapp.ts'
import { buildOrderBy, buildWhere } from './query.ts'
import { canAssignTo, canDelete, canEdit, scopeWhere } from './permissions.ts'
import { refreshScore } from './insights.ts'
import { detailInclude, listInclude, toDetail, toListItem } from './serialize.ts'

type Tx = Prisma.TransactionClient

export async function listLeads(f: LeadFilters, user: SessionUser): Promise<LeadListResponse> {
  const where = buildWhere(f, user)
  // Los conteos de las pestanas ignoran el filtro de estado: cada pestana muestra cuantos leads tendria.
  const countsWhere = buildWhere({ ...f, status: [] }, user)
  const [total, rows, byStatus] = await prisma.$transaction([
    prisma.lead.count({ where }),
    prisma.lead.findMany({
      where,
      include: listInclude,
      orderBy: buildOrderBy(f),
      skip: (f.page - 1) * f.pageSize,
      take: f.pageSize,
    }),
    prisma.lead.groupBy({ by: ['status'], where: countsWhere, orderBy: { status: 'asc' }, _count: { _all: true } }),
  ])
  const statusCounts = Object.fromEntries(LEAD_STATUSES.map((s) => [s, 0])) as Record<LeadStatus, number>
  for (const r of byStatus) statusCounts[r.status] = (r._count as { _all: number })._all
  return { items: rows.map(toListItem), total, page: f.page, pageSize: f.pageSize, statusCounts }
}

async function findVisible(code: string, user: SessionUser) {
  // Un lead fuera del alcance responde 404, no 403: no se confirma que exista.
  const lead = await prisma.lead.findFirst({ where: { code, ...scopeWhere(user) }, include: detailInclude })
  if (!lead) throw notFound('Lead')
  return lead
}

export async function getLead(code: string, user: SessionUser) {
  return toDetail(await findVisible(code, user), user)
}

async function assertReferences(
  tx: Tx,
  user: SessionUser,
  data: { assignedToId?: string; businessLineId?: string; productId?: string | null },
  currentLineId?: string,
) {
  if (data.assignedToId) {
    if (!canAssignTo(user, data.assignedToId)) throw forbidden('Solo puede asignarse leads a usted mismo')
    const assignee = await tx.user.findFirst({ where: { id: data.assignedToId, active: true } })
    if (!assignee) throw new HttpError(400, 'VALIDATION', 'Responsable no valido', { assignedToId: 'Responsable no valido' })
  }
  const lineId = data.businessLineId ?? currentLineId
  if (data.businessLineId) {
    const line = await tx.businessLine.findFirst({ where: { id: data.businessLineId, active: true } })
    if (!line) throw new HttpError(400, 'VALIDATION', 'Linea no valida', { businessLineId: 'Linea no valida' })
  }
  if (data.productId) {
    const product = await tx.product.findFirst({ where: { id: data.productId, businessLineId: lineId } })
    if (!product) {
      throw new HttpError(400, 'VALIDATION', 'El producto no pertenece a la linea', { productId: 'Producto no valido para la linea' })
    }
  }
}

// Linea y producto con los que queda el lead tras el cambio. El producto pertenece a su linea: si cambia
// la linea y no se envio otro, el anterior ya no aplica.
function resultingInterest(
  lead: { businessLineId: string; productId: string | null },
  input: { businessLineId?: string; productId?: string | null },
) {
  const businessLineId = input.businessLineId ?? lead.businessLineId
  const kept = businessLineId === lead.businessLineId ? lead.productId : null
  return { businessLineId, productId: input.productId === undefined ? kept : input.productId }
}

// Solo se escribe si vino en la peticion: reescribir lo leido pisaria un cambio simultaneo de otra persona.
const sendsInterest = (input: { businessLineId?: string; productId?: string | null }) =>
  input.businessLineId !== undefined || input.productId !== undefined

async function assertInterest(tx: Tx, status: LeadStatus, interest: { businessLineId: string; productId: string | null }) {
  if (INTEREST_OPTIONAL_STATUSES.includes(status)) return
  const line = await tx.businessLine.findUniqueOrThrow({
    where: { id: interest.businessLineId },
    select: { name: true, _count: { select: { products: { where: { active: true } } } } },
  })
  const fields = interestErrors({
    hasProducts: line._count.products > 0,
    productId: interest.productId,
    unclassified: line.name === env.INGEST_BUSINESS_LINE,
  })
  if (Object.keys(fields).length === 0) return
  throw new HttpError(400, 'VALIDATION', `Indique linea de negocio y producto para pasar a ${STATUS_LABELS[status]}`, fields)
}

// Secuencial por anio con upsert atomico: el prototipo anterior usaba un numero aleatorio y podia repetir codigos.
export async function nextCode(tx: Tx, entryDate: string) {
  const year = Number(entryDate.slice(0, 4))
  const seq = await tx.leadSequence.upsert({
    where: { year },
    create: { year, last: 1 },
    update: { last: { increment: 1 } },
  })
  return `LEAD-${year}-${String(seq.last).padStart(4, '0')}`
}

export async function createLead(input: LeadCreate, user: SessionUser) {
  const code = await prisma.$transaction(async (tx) => {
    await assertReferences(tx, user, input)
    const newCode = await nextCode(tx, input.entryDate)
    const created = await tx.lead.create({
      data: {
        ...input,
        code: newCode,
        entryDate: toDate(input.entryDate),
        nextActionAt: input.nextActionAt ? toDate(input.nextActionAt) : null,
        lossReason: input.status === 'PERDIDO' ? input.lossReason : null,
        createdById: user.id,
        interactions: {
          create: { type: 'CREACION', userId: user.id, toStatus: input.status, content: 'Lead registrado' },
        },
      },
    })
    await refreshScore(tx, created.id)
    await notify(tx, {
      actorId: user.id,
      leadId: created.id,
      message: `${user.name} le asigno un lead nuevo`,
      type: 'ASIGNACION',
      userId: input.assignedToId,
    })
    return newCode
  })
  const detail = await getLead(code, user)
  void notifyAssignment(detail.id, user.id)
  return detail
}

async function findEditable(code: string, user: SessionUser) {
  const lead = await findVisible(code, user)
  if (!canEdit(user, lead)) throw forbidden('No puede modificar este lead')
  return lead
}

export async function updateLead(code: string, input: LeadUpdate, user: SessionUser) {
  const lead = await findEditable(code, user)
  // La edicion no trae el estado, asi que la regla de leadRules no lo ve: se revisa contra el guardado.
  if (NO_ACTION_STATUSES.includes(lead.status) && (input.nextAction || input.nextActionAt)) {
    const message = noActionMessage(lead.status)
    throw new HttpError(400, 'VALIDATION', message, { nextAction: message })
  }
  const reassigned = Boolean(input.assignedToId && input.assignedToId !== lead.assignedToId)
  // Un lead automatico espera como Nuevo sin responsable; al repartirlo deja de contar como sin atender.
  const firstAssignment = reassigned && !lead.assignedToId && lead.status === 'NUEVO'
  await prisma.$transaction(async (tx) => {
    await assertReferences(tx, user, input, lead.businessLineId)
    const interest = resultingInterest(lead, input)
    if (firstAssignment) await assertInterest(tx, 'ASIGNADO', interest)
    await tx.lead.update({
      where: { id: lead.id },
      data: {
        ...input,
        ...(input.entryDate && { entryDate: toDate(input.entryDate) }),
        ...(input.nextActionAt !== undefined && { nextActionAt: input.nextActionAt ? toDate(input.nextActionAt) : null }),
        ...(sendsInterest(input) && interest),
        ...(firstAssignment && { status: 'ASIGNADO' as const }),
      },
    })
    await refreshScore(tx, lead.id)
    if (reassigned && input.assignedToId) {
      const assignee = await tx.user.findUniqueOrThrow({ where: { id: input.assignedToId }, select: { name: true } })
      await tx.interaction.create({
        data: {
          leadId: lead.id,
          userId: user.id,
          type: 'ASIGNACION',
          content: `Asignado a ${assignee.name}`,
          ...(firstAssignment && { toStatus: 'ASIGNADO' as const }),
        },
      })
      await notify(tx, {
        actorId: user.id,
        leadId: lead.id,
        message: `${user.name} le asigno este lead`,
        type: 'ASIGNACION',
        userId: input.assignedToId,
      })
    }
  })
  if (reassigned) void notifyAssignment(lead.id, user.id)
  return getLead(code, user)
}

export async function changeStatus(code: string, input: StatusChange, user: SessionUser) {
  const lead = await findEditable(code, user)
  if (lead.status === input.status && !input.note) return toDetail(lead, user)
  const interest = resultingInterest(lead, input)
  await prisma.$transaction(async (tx) => {
    await assertReferences(tx, user, { businessLineId: input.businessLineId, productId: input.productId }, lead.businessLineId)
    if (lead.status !== input.status) await assertInterest(tx, input.status, interest)
    await tx.lead.update({
      where: { id: lead.id },
      data: {
        status: input.status,
        lossReason: input.status === 'PERDIDO' ? input.lossReason : null,
        ...(sendsInterest(input) && interest),
        ...(NO_ACTION_STATUSES.includes(input.status) && { nextAction: null, nextActionAt: null }),
      },
    })
    await refreshScore(tx, lead.id)
    await tx.interaction.create({
      data: {
        leadId: lead.id,
        userId: user.id,
        type: 'CAMBIO_ESTADO',
        fromStatus: lead.status,
        toStatus: input.status,
        content:
          input.note ??
          (input.status === 'PERDIDO'
            ? `Motivo: ${input.lossReason}`
            : `${STATUS_LABELS[lead.status]} a ${STATUS_LABELS[input.status]}`),
      },
    })
    if (lead.status !== input.status) {
      await notify(tx, {
        actorId: user.id,
        leadId: lead.id,
        message: `${user.name} cambio el estado a ${STATUS_LABELS[input.status]}`,
        type: 'ACTIVIDAD',
        userId: lead.assignedToId,
      })
    }
  })
  return getLead(code, user)
}

// Se borra la accion en vez de marcarla: el lead queda sin seguimiento a la vista hasta que se defina la
// siguiente, y lo hecho no se pierde porque queda en la bitacora.
export async function completeNextAction(code: string, user: SessionUser) {
  const lead = await findEditable(code, user)
  if (!lead.nextAction) throw new HttpError(400, 'VALIDATION', 'El lead no tiene proxima accion')
  await prisma.$transaction(async (tx) => {
    await tx.lead.update({ where: { id: lead.id }, data: { nextAction: null, nextActionAt: null } })
    await refreshScore(tx, lead.id)
    await tx.interaction.create({
      data: { content: lead.nextAction!, leadId: lead.id, type: 'ACCION_COMPLETADA', userId: user.id },
    })
    await notify(tx, {
      actorId: user.id,
      leadId: lead.id,
      message: `${user.name} completo la proxima accion`,
      type: 'ACTIVIDAD',
      userId: lead.assignedToId,
    })
  })
  return getLead(code, user)
}

// Se mira la firma del archivo y no el tipo que declara el navegador, que se puede falsear.
function sniffImage(buf: Buffer) {
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg'
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  return null
}

function toAttachments(images: string[]) {
  return images.map((b64, i) => {
    const data = Buffer.from(b64, 'base64')
    const mimeType = sniffImage(data)
    if (!mimeType) throw new HttpError(400, 'VALIDATION', 'Solo se aceptan imagenes PNG, JPG o WebP', { [`images.${i}`]: 'Imagen no valida' })
    if (data.length > NOTE_IMAGE_MAX_BYTES) {
      throw new HttpError(400, 'VALIDATION', 'Cada imagen debe pesar menos de 1.5 MB', { [`images.${i}`]: 'Imagen muy pesada' })
    }
    return { data, mimeType, size: data.length }
  })
}

export async function addNote(code: string, note: NoteInput, user: SessionUser) {
  const lead = await findEditable(code, user)
  const attachments = toAttachments(note.images)
  await prisma.$transaction(async (tx) => {
    await tx.interaction.create({
      data: {
        attachments: { create: attachments },
        content: note.content,
        leadId: lead.id,
        type: 'NOTA',
        userId: user.id,
      },
    })
    // Una nota es gestion: debe mover la fecha de ultima actualizacion del lead.
    await tx.lead.update({ where: { id: lead.id }, data: { updatedAt: new Date() } })
    await notify(tx, {
      actorId: user.id,
      leadId: lead.id,
      message: `${user.name} agrego una nota`,
      type: 'ACTIVIDAD',
      userId: lead.assignedToId,
    })
  })
  return getLead(code, user)
}

// Una sola consulta con el alcance del usuario: quien no ve el lead recibe 404 igual que con el lead.
export async function getAttachment(code: string, id: string, user: SessionUser) {
  const file = await prisma.attachment.findFirst({
    where: { id, interaction: { lead: { code, ...scopeWhere(user) } } },
    select: { data: true, mimeType: true },
  })
  if (!file) throw notFound('Imagen')
  return file
}

export async function deleteLead(code: string, user: SessionUser) {
  if (!canDelete(user)) throw forbidden('Solo un administrador puede eliminar leads')
  const lead = await findVisible(code, user)
  await prisma.lead.delete({ where: { id: lead.id } })
  await audit(user.id, 'LEAD_ELIMINADO', `${lead.code} - ${lead.contactName}`)
}
