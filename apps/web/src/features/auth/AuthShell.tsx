import type { ReactNode } from 'react'
import { MessageCircle, ShieldCheck } from 'lucide-react'
import { Avatar } from '@/components/states'
import { StatusBadge } from '@/components/status'
import { Logo } from '@/app/layout'
import { ThemeToggle } from '@/components/theme'

export const inputClass =
  'h-10 w-full rounded-md border border-stone-300 bg-surface pr-3 pl-10 text-sm text-stone-900 shadow-xs placeholder:text-stone-400 transition-colors focus:border-brand-600 focus:ring-2 focus:ring-brand-600/20 focus:outline-none aria-[invalid=true]:border-red-500 aria-[invalid=true]:ring-red-500/15'

// Mismos tonos que el embudo del tablero: azul para las etapas abiertas y verde de la marca para el cierre.
const FUNNEL_PREVIEW = [
  { label: 'Nuevo', w: 82, color: '#1a58b0' },
  { label: 'Contactado', w: 64, color: '#1a58b0' },
  { label: 'En seguimiento', w: 48, color: '#1a58b0' },
  { label: 'Oportunidad', w: 34, color: '#1a58b0' },
  { label: 'Ganado', w: 22, color: '#7cb82f' },
]

/** Vista previa decorativa del sistema: muestra lo que el usuario encontrara al ingresar. */
function ProductPreview() {
  return (
    <div aria-hidden className="relative mx-auto h-[23rem] w-full max-w-[30rem] select-none">
      <div className="absolute top-0 left-0 w-[17rem] rounded-xl bg-surface p-5 shadow-2xl shadow-brand-950/40">
        <p className="text-xs font-medium text-stone-500">Embudo comercial</p>
        <div className="mt-3 space-y-2.5">
          {FUNNEL_PREVIEW.map((f) => (
            <div key={f.label} className="flex items-center gap-2">
              <span className="w-24 truncate text-[11px] text-stone-500">{f.label}</span>
              <span className="h-2 flex-1 overflow-hidden bg-stone-100">
                <span className="block h-full" style={{ width: `${f.w}%`, background: f.color }} />
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="absolute top-8 right-0 w-[12.5rem] rounded-xl bg-surface p-4 shadow-2xl shadow-brand-950/40">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-stone-500">Tasa de cierre</p>
          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">+4,2</span>
        </div>
        <p className="mt-1 text-3xl font-semibold tracking-tight text-stone-900">44,6 %</p>
        <svg viewBox="0 0 160 40" className="mt-2 h-10 w-full">
          <path
            d="M0 32 L20 28 L40 30 L60 20 L80 22 L100 14 L120 16 L140 8 L160 6"
            fill="none"
            stroke="#1a58b0"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      </div>

      <div className="absolute right-6 bottom-0 left-10 rounded-xl bg-surface p-4 shadow-2xl shadow-brand-950/40">
        <div className="flex items-center gap-3">
          <Avatar name="Ana Rodriguez" className="size-10 text-xs" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-stone-900">Ana Rodriguez</p>
            <p className="truncate text-xs text-stone-500">Finca La Sabana / Tractor 75 HP</p>
          </div>
          <StatusBadge status="OPORTUNIDAD" />
        </div>
        <div className="mt-3 flex items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
          <MessageCircle className="size-3.5" />
          <span className="font-medium">Hoy:</span> enviar cotizacion por WhatsApp
        </div>
      </div>
    </div>
  )
}

/** Armazon comun del login y la solicitud de acceso: formulario a la izquierda y panel de marca a la derecha. */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-surface lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col px-6 py-8 sm:px-12 lg:px-16">
        <div className="flex items-center justify-between">
          <Logo className="h-9 w-[6.3rem]" />
          <ThemeToggle className="flex size-9 items-center justify-center rounded-lg text-stone-500 transition-colors hover:bg-stone-100 hover:text-stone-900" />
        </div>

        <div className="flex flex-1 items-center py-12">
          <div className="mx-auto w-full max-w-sm">{children}</div>
        </div>

        <p className="flex items-center gap-1.5 text-xs text-stone-400">
          <ShieldCheck className="size-3.5" />
          Prototipo interno de CRAISA. Uso exclusivo con datos ficticios.
        </p>
      </div>

      <div className="relative hidden overflow-hidden bg-brand-700 lg:flex lg:flex-col lg:justify-center lg:px-14 xl:px-20">
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.07] [background-image:repeating-linear-gradient(115deg,white_0_1px,transparent_1px_36px)]"
        />
        <div className="relative">
          <span aria-hidden className="mb-6 block h-1.5 w-14 -skew-x-[20deg] bg-lime-brand" />
          <p className="max-w-md font-display text-[2.5rem] leading-[1.1] font-semibold tracking-[-0.01em] text-white">
            Cada consulta comercial, registrada y con seguimiento.
          </p>
          <p className="mt-5 max-w-md text-base text-brand-100">
            Centralice los leads de todos los canales, sepa que toca hacer hoy y mida los resultados de Mercadeo y Ventas.
          </p>
          <div className="mt-12">
            <ProductPreview />
          </div>
        </div>
      </div>
    </div>
  )
}
