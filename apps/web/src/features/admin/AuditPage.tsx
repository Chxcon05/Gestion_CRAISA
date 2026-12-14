import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Bot, ChevronLeft, ChevronRight, Download, FileText, KeyRound, Trash2, UserCog, type LucideIcon } from 'lucide-react'
import { AUDIT_ACTIONS, AUDIT_ACTION_LABELS, type AuditAction, type AuditEntry, type AuditListResponse, type Catalogs } from '@craisa/shared'
import { api, toSearch } from '@/lib/api'
import { formatDate, formatNumber, shiftIso, todayIso } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Field } from '@/components/ui/field'
import { Input, NativeSelect } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Avatar, EmptyState, ErrorState, PageHeader } from '@/components/states'
import { useCatalogs } from '@/features/leads/hooks'
import { AuditDetail } from './AuditDetail'

// Las opciones van por su etiqueta visible, no por el codigo: asi las lee el admin.
const ACTION_OPTIONS = [...AUDIT_ACTIONS].sort((a, b) => AUDIT_ACTION_LABELS[a].localeCompare(AUDIT_ACTION_LABELS[b], 'es'))

const actionLabel = (a: string) => AUDIT_ACTION_LABELS[a as AuditAction] ?? a

type Kind = 'acceso' | 'borrado' | 'exportacion' | 'lead' | 'usuario'

// El color agrupa por tipo, no por accion: con 16 colores nadie los distingue. Los borrados van en rojo
// porque son lo que el admin suele venir a buscar aqui.
const KINDS: Record<Kind, { icon: LucideIcon; tone: string }> = {
  acceso: { icon: KeyRound, tone: 'bg-sky-50 text-sky-700 ring-sky-600/15' },
  borrado: { icon: Trash2, tone: 'bg-red-50 text-red-700 ring-red-600/15' },
  exportacion: { icon: Download, tone: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15' },
  lead: { icon: FileText, tone: 'bg-brand-50 text-brand-700 ring-brand-600/15' },
  usuario: { icon: UserCog, tone: 'bg-indigo-50 text-indigo-700 ring-indigo-600/15' },
}

const ACTION_KIND: Record<AuditAction, Kind> = {
  CONTRASENA_RESTABLECIDA: 'acceso',
  ENLACE_CONTRASENA: 'acceso',
  EXPORTACION_CSV: 'exportacion',
  EXPORTACION_EXCEL: 'exportacion',
  IMPORTACION: 'lead',
  LEAD_AUTOMATICO: 'lead',
  LEAD_ELIMINADO: 'borrado',
  LEAD_FUSIONADO: 'lead',
  LINEA_ELIMINADA: 'borrado',
  LOGIN: 'acceso',
  PRODUCTO_ELIMINADO: 'borrado',
  REGISTRO_SOLICITADO: 'acceso',
  USUARIO_ACTUALIZADO: 'usuario',
  USUARIO_APROBADO: 'usuario',
  USUARIO_CREADO: 'usuario',
  USUARIO_ELIMINADO: 'borrado',
}

const TZ = 'America/Costa_Rica'
// El dia se corta en hora de Costa Rica, igual que los filtros Desde y Hasta del API.
const dayKey = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(iso))
const timeOf = (iso: string) => new Intl.DateTimeFormat('es-CR', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

function dayLabel(key: string) {
  const today = todayIso()
  if (key === today) return 'Hoy'
  if (key === shiftIso(today, -1)) return 'Ayer'
  const sameYear = key.slice(0, 4) === today.slice(0, 4)
  const text = formatDate(key, { weekday: 'long', day: 'numeric', month: 'long', year: sameYear ? undefined : 'numeric' })
  return text.charAt(0).toUpperCase() + text.slice(1)
}

function groupByDay(items: AuditEntry[]) {
  const groups: { key: string; items: AuditEntry[] }[] = []
  for (const e of items) {
    const key = dayKey(e.createdAt)
    const last = groups.at(-1)
    if (last?.key === key) last.items.push(e)
    else groups.push({ key, items: [e] })
  }
  return groups
}

interface Query {
  action: string
  from: string
  page: number
  to: string
  userId: string
}

const EMPTY: Query = { action: '', from: '', page: 1, to: '', userId: '' }

export function AuditPage() {
  const [q, setQ] = useState<Query>(EMPTY)
  const catalogs = useCatalogs()
  const audit = useQuery({
    queryKey: ['audit', q],
    queryFn: () => api<AuditListResponse>(`/audit${toSearch({ ...q })}`),
    placeholderData: keepPreviousData,
  })
  const set = (patch: Partial<Query>) => setQ((prev) => ({ ...prev, page: 1, ...patch }))
  const data = audit.data
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  const filtered = q.action || q.userId || q.from || q.to

  return (
    <>
      <PageHeader title="Auditoria" description="Ingresos, exportaciones, borrados y cambios de usuarios." />
      <Card className="overflow-hidden">
        <div className="grid gap-3 border-b border-stone-200/80 p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto_auto] lg:items-end">
          <Field label="Accion" htmlFor="audit-action">
            <NativeSelect id="audit-action" value={q.action} onChange={(e) => set({ action: e.target.value })}>
              <option value="">Todas</option>
              {ACTION_OPTIONS.map((a) => (
                <option key={a} value={a}>
                  {AUDIT_ACTION_LABELS[a]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Usuario" htmlFor="audit-user">
            <NativeSelect id="audit-user" value={q.userId} onChange={(e) => set({ userId: e.target.value })}>
              <option value="">Todos</option>
              {catalogs.data?.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Desde" htmlFor="audit-from">
            <Input id="audit-from" type="date" value={q.from} max={q.to || undefined} onChange={(e) => set({ from: e.target.value })} />
          </Field>
          <Field label="Hasta" htmlFor="audit-to">
            <Input id="audit-to" type="date" value={q.to} min={q.from || undefined} onChange={(e) => set({ to: e.target.value })} />
          </Field>
          <Button variant="secondary" onClick={() => setQ(EMPTY)} disabled={!filtered}>
            Limpiar
          </Button>
        </div>

        {audit.isPending ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : audit.isError ? (
          <ErrorState message={audit.error.message} onRetry={() => audit.refetch()} />
        ) : data && data.items.length === 0 ? (
          <EmptyState title="Sin registros" description={filtered ? 'Ningun registro coincide con estos filtros.' : 'Aun no hay acciones registradas.'} />
        ) : (
          data && (
            <div className={cn('transition-opacity', audit.isPlaceholderData && 'opacity-60')}>
              {groupByDay(data.items).map((g) => (
                <section key={g.key} aria-labelledby={`audit-day-${g.key}`}>
                  <h2
                    id={`audit-day-${g.key}`}
                    className="flex items-center justify-between border-b border-stone-200/80 bg-stone-50 px-4 py-2 text-xs font-semibold text-stone-600 sm:px-5"
                  >
                    {dayLabel(g.key)}
                    <span className="font-normal text-stone-500 tabular-nums">
                      {g.items.length} {g.items.length === 1 ? 'registro' : 'registros'}
                    </span>
                  </h2>
                  <ol className="divide-y divide-stone-100">
                    {g.items.map((e) => (
                      <AuditRow key={e.id} entry={e} catalogs={catalogs.data} />
                    ))}
                  </ol>
                </section>
              ))}
              <div className="flex items-center justify-between gap-3 border-t border-stone-200/80 px-4 py-3 text-sm text-stone-600">
                <span>
                  {formatNumber(data.total)} {data.total === 1 ? 'registro' : 'registros'}
                </span>
                <div className="flex items-center gap-2">
                  <span className="tabular-nums">
                    Pagina {data.page} de {pages}
                  </span>
                  <Button variant="secondary" size="icon" aria-label="Pagina anterior" disabled={data.page <= 1} onClick={() => setQ((p) => ({ ...p, page: p.page - 1 }))}>
                    <ChevronLeft />
                  </Button>
                  <Button variant="secondary" size="icon" aria-label="Pagina siguiente" disabled={data.page >= pages} onClick={() => setQ((p) => ({ ...p, page: p.page + 1 }))}>
                    <ChevronRight />
                  </Button>
                </div>
              </div>
            </div>
          )
        )}
      </Card>
    </>
  )
}

function AuditRow({ entry, catalogs }: { entry: AuditEntry; catalogs: Catalogs | undefined }) {
  const kind = KINDS[ACTION_KIND[entry.action as AuditAction] ?? 'lead']
  const Icon = kind.icon
  return (
    <li className="flex gap-3 px-4 py-3.5 sm:gap-4 sm:px-5">
      <span className={cn('mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset', kind.tone)}>
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="font-semibold text-stone-900">{actionLabel(entry.action)}</p>
          <time dateTime={entry.createdAt} className="text-xs whitespace-nowrap text-stone-500 tabular-nums">
            {timeOf(entry.createdAt)}
          </time>
        </div>
        <div className="mt-1">
          <AuditDetail entry={entry} catalogs={catalogs} />
        </div>
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-stone-500">
          {entry.user ? (
            <>
              <Avatar name={entry.user.name} className="size-5 text-[9px]" />
              {entry.user.name}
            </>
          ) : (
            <>
              <span className="inline-flex size-5 items-center justify-center rounded-full bg-stone-100 text-stone-500">
                <Bot className="size-3" aria-hidden />
              </span>
              Sistema
            </>
          )}
        </p>
      </div>
    </li>
  )
}
