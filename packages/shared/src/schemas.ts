import { z } from 'zod'
import { AUDIT_ACTIONS, CHANNELS, DEPARTMENTS, LEAD_STATUSES, NO_ACTION_STATUSES, ROLES, type LeadStatus } from './enums.ts'

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use el formato AAAA-MM-DD')
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Fecha no valida')

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Maximo ${max} caracteres`)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))

const phone = z
  .string()
  .trim()
  .regex(/^[+\d][\d\s-]{6,19}$/, 'Telefono no valido')

export const leadBaseSchema = z.object({
  entryDate: isoDate,
  contactName: z.string().trim().min(2, 'Ingrese el nombre').max(120),
  company: optionalText(120),
  phone: z.union([phone, z.literal('')]).optional().nullable().transform((v) => (v ? v : null)),
  email: z
    .union([z.string().trim().email('Correo no valido').max(160), z.literal('')])
    .optional()
    .nullable()
    .transform((v) => (v ? v.toLowerCase() : null)),
  channel: z.enum(CHANNELS, { errorMap: () => ({ message: 'Seleccione el canal' }) }),
  businessLineId: z.string().min(1, 'Seleccione la linea'),
  productId: optionalText(40),
  description: z.string().trim().min(5, 'Describa la consulta (minimo 5 caracteres)').max(2000),
  assignedToId: z.string().min(1, 'Seleccione el responsable'),
  status: z.enum(LEAD_STATUSES).default('NUEVO'),
  nextAction: optionalText(200),
  nextActionAt: z.union([isoDate, z.literal('')]).optional().nullable().transform((v) => (v ? v : null)),
  lossReason: optionalText(500),
})

type LeadShape = z.infer<typeof leadBaseSchema>

export const LOST_NO_ACTION = 'Un lead perdido no lleva proxima accion'
export const NOT_APPLICABLE_NO_ACTION = 'Un lead que no aplica no lleva proxima accion'
export const NO_RESPONSE_NO_ACTION = 'Un lead sin respuesta del cliente no lleva proxima accion'

export const noActionMessage = (status: LeadStatus) =>
  status === 'NO_APLICA' ? NOT_APPLICABLE_NO_ACTION : status === 'NO_RESPONDIO' ? NO_RESPONSE_NO_ACTION : LOST_NO_ACTION

// Reglas que cruzan campos; se reusan en crear, editar e importar para que el mensaje sea el mismo.
export function leadRules(v: Partial<LeadShape>, ctx: z.RefinementCtx) {
  if ('phone' in v || 'email' in v) {
    if (!v.phone && !v.email) {
      ctx.addIssue({ code: 'custom', path: ['phone'], message: 'Indique telefono o correo' })
    }
  }
  if (v.status === 'PERDIDO' && !v.lossReason) {
    ctx.addIssue({ code: 'custom', path: ['lossReason'], message: 'Indique el motivo de perdida' })
  }
  if (v.status && NO_ACTION_STATUSES.includes(v.status) && (v.nextAction || v.nextActionAt)) {
    ctx.addIssue({ code: 'custom', path: ['nextAction'], message: noActionMessage(v.status) })
  }
  if (v.nextActionAt && !v.nextAction) {
    ctx.addIssue({ code: 'custom', path: ['nextAction'], message: 'Describa la proxima accion' })
  }
}

export const leadCreateSchema = leadBaseSchema.superRefine(leadRules)
export type LeadCreateInput = z.input<typeof leadCreateSchema>
export type LeadCreate = z.output<typeof leadCreateSchema>

// El estado no se edita aqui: pasa por statusChangeSchema para que quede en la bitacora.
export const leadUpdateSchema = leadBaseSchema.omit({ status: true }).partial().superRefine(leadRules)
export type LeadUpdate = z.output<typeof leadUpdateSchema>

export const statusChangeSchema = z
  .object({
    status: z.enum(LEAD_STATUSES),
    note: optionalText(2000),
    lossReason: optionalText(500),
    businessLineId: leadBaseSchema.shape.businessLineId.optional(),
    // Sin enviar (undefined) conserva el que tiene; vacio (null) lo quita.
    productId: leadBaseSchema.shape.productId.optional(),
  })
  .superRefine((v, ctx) => {
    if (v.status === 'PERDIDO' && !v.lossReason) {
      ctx.addIssue({ code: 'custom', path: ['lossReason'], message: 'Indique el motivo de perdida' })
    }
  })
export type StatusChange = z.output<typeof statusChangeSchema>

/** Lo que falta para que un lead avance de estado. Una linea sin productos en el catalogo basta por si sola. */
export function interestErrors(v: { hasProducts: boolean; productId: string | null; unclassified: boolean }) {
  const errors: { businessLineId?: string; productId?: string } = {}
  if (v.unclassified) errors.businessLineId = 'Seleccione la linea'
  else if (v.hasProducts && !v.productId) errors.productId = 'Seleccione el producto'
  return errors
}

// Formulario Contactenos del sitio web. "website" es un campo trampa oculto: una persona lo deja vacio, un bot lo llena.
export const webIngestSchema = leadBaseSchema
  .pick({ company: true, contactName: true, email: true, phone: true })
  .extend({
    businessLine: optionalText(80),
    message: z.string().trim().min(1, 'Escriba el mensaje').max(2000),
    website: z.string().max(0, 'Solicitud no valida').optional(),
  })
  .superRefine(leadRules)
export type WebIngest = z.output<typeof webIngestSchema>

// Basta uno de los dos; el telefono se compara por sus ultimos 8 digitos, asi "+506 8888-1234" y "88881234" coinciden.
export const duplicatesQuerySchema = z.object({
  email: z.string().trim().max(160).optional(),
  exclude: z.string().trim().max(20).optional(),
  phone: z.string().trim().max(30).optional(),
})

export const mergeSchema = z.object({
  from: z.string().trim().regex(/^LEAD-\d{4}-\d{4,}$/, 'Codigo no valido'),
})

export const NOTE_IMAGE_MAX_BYTES = 1_500_000
export const NOTE_IMAGES_MAX = 4

// Llegan en base64 sin el prefijo data:; el API revisa los primeros bytes para saber si de verdad son imagenes.
const noteImage = z
  .string()
  .max(Math.ceil(NOTE_IMAGE_MAX_BYTES / 3) * 4, 'Cada imagen debe pesar menos de 1.5 MB')
  .regex(/^[A-Za-z0-9+/]+={0,2}$/, 'Imagen no valida')

export const noteSchema = z
  .object({
    content: z.string().trim().max(2000).default(''),
    images: z.array(noteImage).max(NOTE_IMAGES_MAX, `Maximo ${NOTE_IMAGES_MAX} imagenes por nota`).default([]),
  })
  .refine((n) => n.content !== '' || n.images.length > 0, { message: 'Escriba la nota', path: ['content'] })
export type NoteInput = z.output<typeof noteSchema>

// Los arrays llegan por query string como "A,B" o repetidos (?status=A&status=B).
const csvArray = <T extends z.ZodTypeAny>(item: T) =>
  z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => (v === undefined ? [] : (Array.isArray(v) ? v : v.split(',')).filter(Boolean)))
    .pipe(z.array(item))

export const SORT_FIELDS = ['code', 'contactName', 'entryDate', 'nextActionAt', 'score', 'status', 'updatedAt'] as const

export const leadFiltersSchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: csvArray(z.enum(LEAD_STATUSES)),
  channel: csvArray(z.enum(CHANNELS)),
  businessLineId: csvArray(z.string()),
  assignedToId: z.string().optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  overdue: z.enum(['1']).optional(),
  /** Proxima accion de leads abiertos para hoy o para los proximos 7 dias (sin hoy). */
  due: z.enum(['today', 'week']).optional(),
  sort: z.enum(SORT_FIELDS).default('entryDate'),
  dir: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(20),
})
export type LeadFilters = z.output<typeof leadFiltersSchema>

// El tablero y el calendario usan los filtros del listado sin estado, orden ni paginacion:
// el tablero ya separa por estado y el calendario solo muestra leads abiertos.
export const viewFiltersSchema = leadFiltersSchema.omit({ dir: true, page: true, pageSize: true, sort: true, status: true })
export type ViewFilters = z.output<typeof viewFiltersSchema>

export const calendarQuerySchema = viewFiltersSchema.extend({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Use el formato AAAA-MM'),
})
export type CalendarQuery = z.output<typeof calendarQuerySchema>

export const auditQuerySchema = z.object({
  action: z.enum(AUDIT_ACTIONS).optional(),
  from: isoDate.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(100).default(50),
  to: isoDate.optional(),
  userId: z.string().optional(),
})
export type AuditQuery = z.output<typeof auditQuerySchema>

export const GRANULARITIES =['day', 'month', 'week'] as const
export type Granularity = (typeof GRANULARITIES)[number]

export const dashboardQuerySchema = z.object({
  from: isoDate.optional(),
  to: isoDate.optional(),
  // Sin granularidad el API la elige con granularityFor, segun lo que abarque el historial real.
  granularity: z.enum(GRANULARITIES).optional(),
})

/** Hasta un mes por dia, hasta cuatro meses por semana y mas alla por mes: ni demasiados puntos ni uno solo. */
export function granularityFor(from: string, to: string): Granularity {
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000
  if (days <= 31) return 'day'
  return days <= 120 ? 'week' : 'month'
}

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Correo no valido'),
  password: z.string().min(1, 'Ingrese la contraseña'),
})

// Con solo largo minimo pasaba "aaaaaaaa"; letras y numeros obligan a algo menos facil de adivinar.
const strongPassword = z
  .string()
  .min(8, 'Minimo 8 caracteres')
  .max(100)
  .regex(/[A-Za-z]/, 'Incluya al menos una letra')
  .regex(/\d/, 'Incluya al menos un numero')

// Evolution y wa.me piden el numero con codigo de pais y sin simbolos; 8 digitos se toman como de Costa Rica.
// Vacio borra el numero: ese usuario deja de recibir avisos por WhatsApp. Se usa con nullish porque el
// formulario ya convierte el vacio en null antes de enviarlo, y el API vuelve a validar lo que llega.
export const whatsappSchema = z
  .string()
  .trim()
  // Antes se quitaba todo lo que no fuera digito y "abc88887777" pasaba como numero valido.
  .regex(/^[\d\s()+-]*$/, 'Use solo numeros')
  .transform((v) => v.replace(/\D/g, ''))
  .transform((d) => (d.length === 8 ? `506${d}` : d))
  .refine((d) => d === '' || /^\d{10,15}$/.test(d), 'Use 8 digitos o el numero con codigo de pais')
  // Con solo el largo pasaba "506888877", al que le falta un digito y nunca recibe el aviso.
  .refine((d) => !d.startsWith('506') || d.length === 11, 'Un numero de Costa Rica lleva 8 digitos despues del 506')
  .transform((d) => d || null)

// Mascara de los 8 digitos (xxxx-xxxx) para los campos que ya muestran el +506 fijo al lado. Un 506 al
// inicio solo se quita si sobran digitos, porque un numero local tambien puede empezar asi.
export function maskWhatsappLocal(value: string) {
  let digits = value.replace(/\D/g, '')
  if (digits.length > 8 && digits.startsWith('506')) digits = digits.slice(3)
  digits = digits.slice(0, 8)
  return digits.length > 4 ? `${digits.slice(0, 4)}-${digits.slice(4)}` : digits
}

// Mascara del registro, donde el +506 va dentro del valor: se separa antes para no contarlo como digitos.
export function maskWhatsapp(value: string) {
  const trimmed = value.trim()
  const local = maskWhatsappLocal(trimmed.startsWith('+506') ? trimmed.slice(4) : trimmed)
  return local ? `+506 ${local}` : ''
}

// En la BD va solo con digitos porque asi lo piden Evolution y wa.me; en los campos con el +506 fijo se
// muestra la parte local como se dicta aca. Uno de otro pais se deja entero.
export function whatsappLocal(digits: string | null | undefined) {
  if (!digits) return ''
  const cr = /^506(\d{4})(\d{4})$/.exec(digits)
  return cr ? `${cr[1]}-${cr[2]}` : `+${digits}`
}

// Lo que escribe el admin al lado del +506 fijo: vacio borra el numero; si no, los 8 digitos completos.
export const whatsappLocalSchema = z
  .string()
  .trim()
  .regex(/^(\d{4}-?\d{4})?$/, 'Ingrese los 8 digitos del numero')
  .pipe(whatsappSchema)

export const userCreateSchema = z.object({
  name: z.string().trim().min(2, 'Ingrese el nombre').max(120),
  email: z.string().trim().toLowerCase().email('Correo no valido'),
  password: strongPassword,
  role: z.enum(ROLES),
  // El select del admin manda '' para "Sin departamento".
  department: z.enum(DEPARTMENTS).or(z.literal('')).nullish().transform((v) => v || null),
  whatsapp: whatsappSchema.nullish(),
})

export const CORPORATE_DOMAIN = 'craisa.com'

// Registro publico desde el login: sin rol porque siempre nace Vendedor, y solo correos de la empresa
// para que nadie de afuera llegue siquiera a la lista de solicitudes.
export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Ingrese el nombre').max(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Correo no valido')
    .refine((v) => v.endsWith(`@${CORPORATE_DOMAIN}`), `Use su correo @${CORPORATE_DOMAIN}`),
  password: strongPassword,
  department: z.enum(DEPARTMENTS, { errorMap: () => ({ message: 'Elija su departamento' }) }),
  // Obligatorio aqui, a diferencia del admin: sin numero el vendedor aprobado no recibe el aviso de sus leads.
  // Solo el formato exacto: los vendedores son de aca y asi se evita que se cuele un numero a medias.
  whatsapp: z
    .string({ required_error: 'Ingrese su telefono empresarial', invalid_type_error: 'Ingrese su telefono empresarial' })
    .trim()
    .min(1, 'Ingrese su telefono empresarial')
    .regex(/^\+506 \d{4}-\d{4}$/, 'Use el formato +506 8888-7777')
    .pipe(whatsappSchema),
})

// El token viaja en el fragmento del enlace (#): el navegador no lo manda al servidor al abrir la pagina
// ni lo deja en el Referer; solo llega aqui cuando la persona guarda la clave nueva.
export const passwordResetSchema = z.object({
  token: z.string().trim().min(20, 'Enlace no valido').max(200),
  password: strongPassword,
})

export const userUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  role: z.enum(ROLES).optional(),
  active: z.boolean().optional(),
  password: strongPassword.optional(),
  // Sin transform: undefined deja el departamento como esta y null lo quita.
  department: z.enum(DEPARTMENTS).nullish(),
  whatsapp: whatsappSchema.nullish(),
})

export const catalogItemSchema = z.object({
  name: z.string().trim().min(2, 'Ingrese el nombre').max(80),
  active: z.boolean().optional(),
})

export const productSchema = catalogItemSchema.extend({
  businessLineId: z.string().min(1, 'Seleccione la linea'),
})
