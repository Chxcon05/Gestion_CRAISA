import type { ReactNode } from 'react'
import { Link } from 'react-router'
import {
  CHANNEL_LABELS,
  ROLE_LABELS,
  STATUS_LABELS,
  type AuditEntry,
  type Catalogs,
  type Channel,
  type LeadStatus,
  type Role,
} from '@craisa/shared'
import { formatDate, formatNumber } from '@/lib/format'

// El API guarda el detalle como texto libre pensado para el registro, no para leerlo: las exportaciones
// traen el JSON de los filtros y los cambios de usuario los nombres de campo. Aqui se traducen para el admin;
// si un formato no se reconoce (registros viejos), se muestra el texto tal cual.

const LEAD_CODE = /LEAD-\d{4}-\d{4,}/g

// Campos del formulario de usuario, con el nombre que ve el admin en la pantalla de Usuarios.
const USER_FIELDS: Record<string, string> = {
  active: 'estado',
  department: 'departamento',
  name: 'nombre',
  password: 'contrasena',
  role: 'rol',
  whatsapp: 'WhatsApp',
}

function Chip({ children, mono = false }: { children: ReactNode; mono?: boolean }) {
  return (
    <span
      className={`inline-flex items-center rounded-md bg-stone-100 px-1.5 py-0.5 text-xs text-stone-700 ring-1 ring-stone-200/70 ring-inset ${mono ? 'font-mono' : ''}`}
    >
      {children}
    </span>
  )
}

// Los codigos de leads borrados o absorbidos en una fusion ya no existen: solo se enlazan los que siguen vivos.
function LeadCode({ code, link }: { code: string; link: boolean }) {
  if (!link) return <Chip mono>{code}</Chip>
  return (
    <Link to={`/leads/${code}`} className="rounded-md font-mono text-xs text-brand-700 underline-offset-2 hover:underline">
      {code}
    </Link>
  )
}

function withLeadCodes(text: string, linkable: (code: string, i: number) => boolean) {
  const parts: ReactNode[] = []
  let last = 0
  let i = 0
  for (const m of text.matchAll(LEAD_CODE)) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    parts.push(<LeadCode key={m.index} code={m[0]} link={linkable(m[0], i++)} />)
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}

const csv = (v: unknown) => (Array.isArray(v) ? v.map(String) : String(v).split(',')).filter(Boolean)

function exportFilters(raw: Record<string, unknown>, catalogs: Catalogs | undefined) {
  const users = new Map(catalogs?.users.map((u) => [u.id, u.name]))
  const lines = new Map(catalogs?.lines.map((l) => [l.id, l.name]))
  const out: [string, string][] = []
  // Orden alfabetico por etiqueta, igual que el resto de enumeraciones visibles.
  if (raw.q) out.push(['Busqueda', `"${String(raw.q)}"`])
  if (raw.channel) out.push(['Canal', csv(raw.channel).map((c) => CHANNEL_LABELS[c as Channel] ?? c).join(', ')])
  if (raw.from) out.push(['Desde', formatDate(String(raw.from))])
  if (raw.status) out.push(['Estado', csv(raw.status).map((s) => STATUS_LABELS[s as LeadStatus] ?? s).join(', ')])
  if (raw.to) out.push(['Hasta', formatDate(String(raw.to))])
  if (raw.businessLineId) out.push(['Linea', csv(raw.businessLineId).map((id) => lines.get(id) ?? 'otra').join(', ')])
  if (raw.due) out.push(['Proxima accion', raw.due === 'today' ? 'hoy' : 'esta semana'])
  if (raw.assignedToId) {
    const id = String(raw.assignedToId)
    out.push(['Responsable', id === 'none' ? 'sin asignar' : (users.get(id) ?? 'otro usuario')])
  }
  if (raw.overdue) out.push(['Vencidas', 'si'])
  return out
}

export function AuditDetail({ entry, catalogs }: { entry: AuditEntry; catalogs: Catalogs | undefined }) {
  const { action, detail } = entry
  if (!detail) return null

  if (action === 'EXPORTACION_CSV' || action === 'EXPORTACION_EXCEL') {
    const m = /^(\d+) registros; filtros (\{.*\})$/.exec(detail)
    if (m) {
      let filters: [string, string][] = []
      try {
        filters = exportFilters(JSON.parse(m[2] ?? '{}') as Record<string, unknown>, catalogs)
      } catch {
        // Un JSON cortado no debe tumbar la pagina: se muestra solo el conteo.
      }
      const n = Number(m[1])
      return (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-stone-800 tabular-nums">
            {formatNumber(n)} {n === 1 ? 'registro' : 'registros'}
          </span>
          {filters.length === 0 ? (
            <span className="text-stone-500">sin filtros</span>
          ) : (
            filters.map(([k, v]) => (
              <Chip key={k}>
                <span className="text-stone-500">{k}:</span>&nbsp;{v}
              </Chip>
            ))
          )}
        </div>
      )
    }
  }

  if (action === 'USUARIO_ACTUALIZADO') {
    const m = /^(\S+): (.*)$/.exec(detail)
    if (m) {
      const fields = (m[2] ?? '')
        .split(',')
        .map((f) => f.trim())
        .filter(Boolean)
        .map((f) => USER_FIELDS[f] ?? f)
        .sort((a, b) => a.localeCompare(b, 'es'))
      return (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-stone-800">{m[1]}</span>
          {fields.length > 0 && <span className="text-stone-500">cambio</span>}
          {fields.map((f) => (
            <Chip key={f}>{f}</Chip>
          ))}
        </div>
      )
    }
  }

  if (action === 'USUARIO_CREADO' || action === 'USUARIO_ELIMINADO') {
    const m = /^(\S+) \((\w+)(?:, (.+))?\)$/.exec(detail)
    if (m) {
      return (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="font-medium text-stone-800">{m[1]}</span>
          <Chip>{ROLE_LABELS[m[2] as Role] ?? m[2]}</Chip>
          {m[3] && <span className="text-stone-500">{m[3]}</span>}
        </div>
      )
    }
  }

  // En una fusion "A en B" el primero desaparece y queda el segundo; un lead automatico sigue existiendo.
  const linkable =
    action === 'LEAD_AUTOMATICO' ? () => true : action === 'LEAD_FUSIONADO' ? (_: string, i: number) => i === 1 : () => false
  return <p className="break-words text-stone-700">{withLeadCodes(detail, linkable)}</p>
}
