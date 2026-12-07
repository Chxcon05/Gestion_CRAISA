import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import * as D from '@radix-ui/react-dialog'
import { CornerDownLeft, Inbox, LayoutDashboard, Package, Plus, ScrollText, Search, Users } from 'lucide-react'
import type { LeadListResponse } from '@craisa/shared'
import { api, toSearch } from '@/lib/api'
import { cn } from '@/lib/utils'
import { StatusBadge } from '@/components/status'
import { useUser } from './auth'

type Item = { key: string; to: string; label: ReactNode; hint?: ReactNode; icon: typeof Inbox }

// En orden alfabetico; las de administracion solo se ofrecen a quien puede abrirlas.
const ACTIONS: (Omit<Item, 'key'> & { label: string; admin?: boolean })[] = [
  { to: '/admin/auditoria', label: 'Auditoria', icon: ScrollText, admin: true },
  { to: '/', label: 'Inicio', icon: LayoutDashboard },
  { to: '/leads', label: 'Leads', icon: Inbox },
  { to: '/leads/nuevo', label: 'Nuevo lead', icon: Plus },
  { to: '/admin/productos', label: 'Productos', icon: Package, admin: true },
  { to: '/admin/usuarios', label: 'Usuarios', icon: Users, admin: true },
]

/** Ctrl+K (Cmd+K en Mac) desde cualquier pantalla; abre o cierra la paleta. */
export function useCommandPaletteShortcut(setOpen: (fn: (open: boolean) => boolean) => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setOpen])
}

function useDebounced(value: string, ms: number) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm" />
        {/* Anclada al 30% y no centrada con translate: asi la caja no salta cuando llegan o cambian los
            resultados, crece hacia abajo y con el contenido tipico queda a media pantalla. */}
        <D.Content
          className="fixed top-[30%] left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl border border-stone-200 bg-surface shadow-2xl focus:outline-none"
          aria-describedby={undefined}
        >
          <D.Title className="sr-only">Buscar</D.Title>
          {/* Se monta al abrir: cada vez empieza vacia y con el foco en el campo. */}
          <Palette onClose={() => onOpenChange(false)} />
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

function Palette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const user = useUser()
  const listId = useId()
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const list = useRef<HTMLUListElement>(null)
  const term = useDebounced(q.trim(), 200)

  const leads = useQuery({
    queryKey: ['leads', 'palette', term],
    queryFn: () => api<LeadListResponse>(`/leads${toSearch({ q: term, pageSize: 6 })}`),
    enabled: term !== '',
    placeholderData: keepPreviousData,
  })

  const typed = q.trim()
  const actions = ACTIONS.filter((a) => (a.admin ? user.role === 'ADMIN' : true)).filter((a) =>
    a.label.toLowerCase().includes(typed.toLowerCase()),
  )
  const leadItems: Item[] =
    typed === ''
      ? []
      : (leads.data?.items ?? []).map((l) => ({
          key: l.code,
          to: `/leads/${l.code}`,
          icon: Inbox,
          label: (
            <span className="flex min-w-0 items-center gap-2">
              <span className="truncate font-medium text-stone-900">{l.contactName}</span>
              <StatusBadge status={l.status} />
            </span>
          ),
          hint: (
            <span className="truncate font-mono text-xs">
              {l.code}
              {l.company && <span className="font-sans"> · {l.company}</span>}
            </span>
          ),
        }))
  const searchAll: Item[] =
    typed === ''
      ? []
      : [{ key: 'all', to: `/leads?q=${encodeURIComponent(typed)}`, icon: Search, label: `Buscar "${typed}" en todos los leads` }]
  const items: Item[] = [...leadItems, ...searchAll, ...actions.map((a) => ({ ...a, key: a.to }))]
  const current = Math.min(active, items.length - 1)

  // La opcion activa se mantiene a la vista al moverse con las flechas.
  useEffect(() => {
    list.current?.querySelectorAll('button')[current]?.scrollIntoView({ block: 'nearest' })
  }, [current])

  const go = (item?: Item) => {
    if (!item) return
    onClose()
    navigate(item.to)
  }

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((current + step + items.length) % Math.max(1, items.length))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      go(items[current])
    }
  }

  const loading = typed !== '' && (leads.isFetching || term !== typed)

  return (
    <>
      <div className="flex items-center gap-3 border-b border-stone-100 px-4">
        <Search className="size-5 shrink-0 text-stone-400" />
        {/* Sin autoFocus: Radix enfoca solo el primer campo al abrir. Las flechas se manejan aqui y el
            foco no sale del campo, por eso las opciones son botones con tabIndex -1. */}
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setActive(0)
          }}
          onKeyDown={onKeyDown}
          placeholder="Buscar leads por nombre, empresa, codigo, telefono..."
          aria-label="Buscar"
          aria-controls={listId}
          className="h-14 min-w-0 flex-1 bg-transparent text-base text-stone-900 placeholder:text-stone-400 focus:outline-none"
        />
        {loading && <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-stone-200 border-t-brand-600" />}
        <kbd className="hidden shrink-0 rounded border border-stone-200 px-1.5 py-0.5 font-sans text-[10px] text-stone-400 sm:block">
          Esc
        </kbd>
      </div>

      <ul ref={list} id={listId} aria-label="Resultados" className="max-h-[min(24rem,50vh)] overflow-y-auto p-2">
        {typed !== '' && leadItems.length === 0 && !loading && (
          <li className="px-3 py-2 text-sm text-stone-500">Ningun lead coincide.</li>
        )}
        {items.map((item, i) => {
          const Icon = item.icon
          const first = i === leadItems.length + searchAll.length && actions.length > 0
          return (
            <li key={item.key}>
              {first && <p className="px-3 pt-2 pb-1 text-[11px] font-medium tracking-wide text-stone-400 uppercase">Ir a</p>}
              <button
                type="button"
                tabIndex={-1}
                data-active={i === current}
                onMouseMove={() => setActive(i)}
                onClick={() => go(item)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-stone-700',
                  i === current && 'bg-stone-100',
                )}
              >
                <Icon className="size-4 shrink-0 text-stone-400" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{item.label}</span>
                  {item.hint && <span className="block truncate text-stone-500">{item.hint}</span>}
                </span>
                {i === current && <CornerDownLeft className="size-4 shrink-0 text-stone-400" />}
              </button>
            </li>
          )
        })}
      </ul>

      <div className="flex items-center gap-4 border-t border-stone-100 bg-stone-50/60 px-4 py-2 text-[11px] text-stone-500">
        <span>
          <kbd className="font-sans">↑↓</kbd> moverse
        </span>
        <span>
          <kbd className="font-sans">Enter</kbd> abrir
        </span>
        <span>
          <kbd className="font-sans">Esc</kbd> cerrar
        </span>
      </div>
    </>
  )
}
