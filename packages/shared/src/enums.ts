// Los valores coinciden con los enums de Prisma; las etiquetas son las visibles en la interfaz.

// Excepcion al orden alfabetico: los estados siguen el embudo comercial del documento de alcance,
// que es como Mercadeo los lee en el tablero y en los filtros.
export const LEAD_STATUSES = [
  'NUEVO',
  'ASIGNADO',
  'CONTACTADO',
  'EN_SEGUIMIENTO',
  'OPORTUNIDAD',
  'GANADO',
  'PERDIDO',
  'NO_APLICA',
] as const
export type LeadStatus = (typeof LEAD_STATUSES)[number]

export const STATUS_LABELS: Record<LeadStatus, string> = {
  NUEVO: 'Nuevo',
  ASIGNADO: 'Asignado',
  CONTACTADO: 'Contactado',
  EN_SEGUIMIENTO: 'En seguimiento',
  OPORTUNIDAD: 'Oportunidad comercial',
  GANADO: 'Ganado',
  PERDIDO: 'Perdido',
  NO_APLICA: 'No aplica',
}

// No aplica es para quien escribe sin ser cliente (un empleado, un proveedor): sale del embudo como
// cerrado, pero no cuenta como venta perdida ni entra en la tasa de cierre.
export const CLOSED_STATUSES: readonly LeadStatus[] = ['GANADO', 'NO_APLICA', 'PERDIDO']

// Ya no se les da seguimiento: una accion pendiente los seguiria mostrando como vencidos o por hacer.
export const NO_ACTION_STATUSES: readonly LeadStatus[] = ['NO_APLICA', 'PERDIDO']

export const CHANNELS = [
  'CORREO',
  'FACEBOOK',
  'FERIA',
  'INSTAGRAM',
  'LLAMADA',
  'OTRO',
  'SITIO_WEB',
  'VISITA_COMERCIAL',
  'WHATSAPP',
] as const
export type Channel = (typeof CHANNELS)[number]

export const CHANNEL_LABELS: Record<Channel, string> = {
  CORREO: 'Correo',
  FACEBOOK: 'Facebook',
  FERIA: 'Feria',
  INSTAGRAM: 'Instagram',
  LLAMADA: 'Llamada',
  OTRO: 'Otro',
  SITIO_WEB: 'Sitio web',
  VISITA_COMERCIAL: 'Visita comercial',
  WHATSAPP: 'WhatsApp',
}

export const ROLES = ['ADMIN', 'VENDEDOR'] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Record<Role, string> = {
  ADMIN: 'Administrador',
  VENDEDOR: 'Vendedor',
}

export const DEPARTMENTS = ['AGRICOLA', 'AGRICULTURA_PRECISION', 'CONSTRUCCION', 'MOVIMIENTO_CARGA'] as const
export type Department = (typeof DEPARTMENTS)[number]

export const DEPARTMENT_LABELS: Record<Department, string> = {
  AGRICOLA: 'Agricola',
  AGRICULTURA_PRECISION: 'Agricultura de precision',
  CONSTRUCCION: 'Construccion',
  MOVIMIENTO_CARGA: 'Movimiento de carga',
}

export const INTERACTION_TYPES = ['ACCION_COMPLETADA', 'ASIGNACION', 'CAMBIO_ESTADO', 'CREACION', 'MENSAJE', 'NOTA'] as const
export type InteractionType = (typeof INTERACTION_TYPES)[number]

export const NOTIFICATION_TYPES = ['ACTIVIDAD', 'ASIGNACION', 'LEAD_AUTOMATICO'] as const
export type NotificationType = (typeof NOTIFICATION_TYPES)[number]

// Acciones que el API escribe en AuditLog; la columna es texto libre, asi que un registro viejo
// con otra accion se muestra con su codigo crudo.
export const AUDIT_ACTIONS = [
  'CONTRASENA_RESTABLECIDA',
  'ENLACE_CONTRASENA',
  'EXPORTACION_CSV',
  'EXPORTACION_EXCEL',
  'IMPORTACION',
  'LEAD_AUTOMATICO',
  'LEAD_ELIMINADO',
  'LEAD_FUSIONADO',
  'LINEA_ELIMINADA',
  'LOGIN',
  'PRODUCTO_ELIMINADO',
  'REGISTRO_SOLICITADO',
  'USUARIO_ACTUALIZADO',
  'USUARIO_APROBADO',
  'USUARIO_CREADO',
  'USUARIO_ELIMINADO',
] as const
export type AuditAction = (typeof AUDIT_ACTIONS)[number]

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  CONTRASENA_RESTABLECIDA: 'Contrasena restablecida',
  ENLACE_CONTRASENA: 'Enlace para restablecer contrasena',
  EXPORTACION_CSV: 'Exportacion a CSV',
  EXPORTACION_EXCEL: 'Exportacion a Excel',
  IMPORTACION: 'Importacion de leads',
  LEAD_AUTOMATICO: 'Lead automatico',
  LEAD_ELIMINADO: 'Lead eliminado',
  LEAD_FUSIONADO: 'Leads fusionados',
  LINEA_ELIMINADA: 'Linea de negocio eliminada',
  LOGIN: 'Ingreso',
  PRODUCTO_ELIMINADO: 'Producto eliminado',
  REGISTRO_SOLICITADO: 'Solicitud de acceso',
  USUARIO_ACTUALIZADO: 'Usuario actualizado',
  USUARIO_APROBADO: 'Usuario aprobado',
  USUARIO_CREADO: 'Usuario creado',
  USUARIO_ELIMINADO: 'Usuario eliminado',
}

/** Roles que ven todos los leads; VENDEDOR solo ve los asignados a el o creados por el. */
export const ROLES_WITH_GLOBAL_SCOPE: readonly Role[] = ['ADMIN']
