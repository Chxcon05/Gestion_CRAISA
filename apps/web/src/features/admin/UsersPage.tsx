import { forwardRef, useState, type InputHTMLAttributes } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { Check, Copy, KeyRound, MessageCircle, Trash2, UserPlus, X } from 'lucide-react'
import {
  DEPARTMENT_LABELS,
  DEPARTMENTS,
  maskWhatsappLocal,
  ROLES,
  ROLE_LABELS,
  userCreateSchema,
  whatsappLocal,
  whatsappLocalSchema,
  type Department,
  type Role,
} from '@craisa/shared'
import type { z } from 'zod'
import { api } from '@/lib/api'
import { formatDate, formatDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useUser } from '@/app/auth'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input, NativeSelect } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Avatar, ErrorState, PageHeader } from '@/components/states'

interface UserRow {
  id: string
  name: string
  email: string
  role: Role
  department: Department | null
  active: boolean
  pending: boolean
  whatsapp: string | null
  createdAt: string
}
interface ResetLink {
  expiresAt: string
  link: string
  user: UserRow
}
// Mismo esquema que el API, pero el WhatsApp llega sin el +506, que va fijo al lado del campo.
const newUserSchema = userCreateSchema.extend({ whatsapp: whatsappLocalSchema.nullish() })
type NewUser = z.input<typeof newUserSchema>
type NewUserData = z.output<typeof newUserSchema>

// El +506 va fuera del input para que no se pueda borrar: el campo solo recibe los 8 digitos.
const CrPhoneInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, onChange, ...props }, ref) => (
    <div className="relative">
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-stone-500">
        +506
      </span>
      <Input
        ref={ref}
        type="tel"
        inputMode="tel"
        maxLength={9}
        className={cn('pl-14', className)}
        onChange={(ev) => {
          // Solo se reescribe si cambia: asignar el mismo valor mandaria el cursor al final.
          const masked = maskWhatsappLocal(ev.target.value)
          if (masked !== ev.target.value) ev.target.value = masked
          onChange?.(ev)
        }}
        {...props}
      />
    </div>
  ),
)
CrPhoneInput.displayName = 'CrPhoneInput'

function NewUserDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient()
  const { register, handleSubmit, reset, formState } = useForm<NewUser, unknown, NewUserData>({
    resolver: zodResolver(newUserSchema),
    defaultValues: { role: 'VENDEDOR' },
  })
  const create = useMutation({
    mutationFn: (v: NewUserData) => api('/users', { method: 'POST', json: v }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['users'] })
      void qc.invalidateQueries({ queryKey: ['catalogs'] })
      toast.success('Usuario creado')
      reset()
      onOpenChange(false)
    },
    onError: (e) => toast.error(e.message),
  })
  const e = formState.errors
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Nuevo usuario"
      description="Comparta la contrasena inicial por un canal seguro."
      footer={
        <>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button form="new-user" type="submit" disabled={create.isPending}>
            Crear usuario
          </Button>
        </>
      }
    >
      <form id="new-user" noValidate onSubmit={handleSubmit((v) => create.mutate(v))} className="space-y-4">
        <Field label="Nombre" htmlFor="u-name" required error={e.name?.message}>
          <Input id="u-name" {...register('name')} aria-invalid={Boolean(e.name)} />
        </Field>
        <Field label="Correo" htmlFor="u-email" required error={e.email?.message}>
          <Input id="u-email" type="email" {...register('email')} aria-invalid={Boolean(e.email)} />
        </Field>
        <Field label="Rol" htmlFor="u-role" required>
          <NativeSelect id="u-role" {...register('role')}>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field label="Departamento" htmlFor="u-department">
          <NativeSelect id="u-department" {...register('department')}>
            <option value="">Sin departamento</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {DEPARTMENT_LABELS[d]}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <Field
          label="WhatsApp"
          htmlFor="u-whatsapp"
          hint="Recibe aqui el aviso de cada lead que se le asigne."
          error={e.whatsapp?.message}
        >
          <CrPhoneInput id="u-whatsapp" placeholder="8888-7777" {...register('whatsapp')} aria-invalid={Boolean(e.whatsapp)} />
        </Field>
        <Field label="Contrasena inicial" htmlFor="u-pass" required error={e.password?.message}>
          <Input
            id="u-pass"
            type="password"
            autoComplete="new-password"
            {...register('password')}
            aria-invalid={Boolean(e.password)}
          />
        </Field>
      </form>
    </Dialog>
  )
}

// Se valida antes de mandar: un numero mal escrito no debe llegar al API ni pisar el que ya servia.
function WhatsappInput({ user, onSave }: { user: UserRow; onSave: (whatsapp: string | null) => void }) {
  const [error, setError] = useState<string | null>(null)
  const errorId = `whatsapp-${user.id}-error`
  const shown = whatsappLocal(user.whatsapp)
  return (
    <div className="w-44">
      {/* key con el numero: tras guardar, el input se remonta con el valor que devolvio el API. */}
      <CrPhoneInput
        key={user.whatsapp ?? ''}
        aria-label={`WhatsApp de ${user.name}`}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        defaultValue={shown}
        onChange={() => error && setError(null)}
        onKeyDown={(ev) => {
          if (ev.key === 'Enter') ev.currentTarget.blur()
          if (ev.key === 'Escape') {
            ev.currentTarget.value = shown
            ev.currentTarget.blur()
          }
        }}
        onBlur={(ev) => {
          const value = ev.target.value.trim()
          // Sin cambios no se valida: un numero de otro pais guardado antes se deja como esta.
          if (value === shown) {
            setError(null)
            return
          }
          const parsed = whatsappLocalSchema.safeParse(value)
          if (!parsed.success) {
            setError(parsed.error.issues[0]?.message ?? 'Numero no valido')
            return
          }
          setError(null)
          if (parsed.data === user.whatsapp) ev.target.value = shown
          else onSave(parsed.data)
        }}
        className="h-8"
      />
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  )
}

function ResetLinkDialog({ reset, onClose }: { reset: ResetLink | null; onClose: () => void }) {
  if (!reset) return null
  const { expiresAt, link, user } = reset
  const firstName = user.name.split(' ')[0]
  const message = `Hola ${firstName}, use este enlace para elegir su nueva contraseña del sistema de leads de CRAISA. Vence el ${formatDateTime(expiresAt)}: ${link}`
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      toast.success('Enlace copiado')
    } catch {
      // Sin HTTPS el navegador bloquea el portapapeles; el enlace sigue a la vista para copiarlo a mano.
      toast.error('No se pudo copiar; seleccione el enlace y copielo a mano')
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Enlace para restablecer la contraseña"
      description={`Hagaselo llegar a ${user.name}. Sirve una sola vez y vence el ${formatDateTime(expiresAt)}.`}
      footer={
        <>
          {user.whatsapp && (
            <Button asChild variant="secondary">
              <a href={`https://wa.me/${user.whatsapp}?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
                <MessageCircle />
                Enviar por WhatsApp
              </a>
            </Button>
          )}
          <Button onClick={() => void copy()}>
            <Copy />
            Copiar enlace
          </Button>
        </>
      }
    >
      <Input
        readOnly
        aria-label="Enlace para restablecer"
        value={link}
        onFocus={(e) => e.target.select()}
        className="font-mono text-xs"
      />
      <p className="mt-3 text-xs text-stone-500">
        Si genera otro enlace, este deja de servir. Usted no conoce la contraseña nueva: la elige {firstName} al abrirlo.
      </p>
    </Dialog>
  )
}

export function UsersPage() {
  const me = useUser()
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const users = useQuery({ queryKey: ['users'], queryFn: () => api<UserRow[]>('/users') })
  const update = useMutation({
    mutationFn: ({ id, ...data }: { id: string; role?: Role; active?: boolean; department?: Department | null; whatsapp?: string | null }) =>
      api(`/users/${id}`, { method: 'PATCH', json: data }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['users'] })
      void qc.invalidateQueries({ queryKey: ['catalogs'] })
      toast.success('Usuario actualizado')
    },
    onError: (e) => toast.error(e.message),
  })
  const [resetLink, setResetLink] = useState<ResetLink | null>(null)
  const createResetLink = useMutation({
    mutationFn: (u: UserRow) => api<{ expiresAt: string; token: string }>(`/users/${u.id}/reset-link`, { method: 'POST' }),
    // El token va en el fragmento (#): el navegador del vendedor no lo manda al servidor al abrir la pagina.
    onSuccess: ({ expiresAt, token }, user) =>
      setResetLink({ expiresAt, link: `${window.location.origin}/restablecer#${token}`, user }),
    onError: (e) => toast.error(e.message),
  })
  const [toDelete, setToDelete] = useState<UserRow | null>(null)
  const remove = useMutation({
    mutationFn: (id: string) => api(`/users/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      // Sus leads quedaron sin responsable: la lista y el tablero cambian tambien.
      for (const key of ['catalogs', 'dashboard', 'leads', 'users']) void qc.invalidateQueries({ queryKey: [key] })
      toast.success(toDelete?.pending ? 'Solicitud rechazada' : 'Usuario eliminado')
      setToDelete(null)
    },
    onError: (e) => toast.error(e.message),
  })

  return (
    <>
      <PageHeader
        title="Usuarios"
        description="Administrador (Mercadeo) gestiona todo y ve y exporta todos los leads; Vendedor solo los suyos."
        actions={
          <Button onClick={() => setOpen(true)}>
            <UserPlus />
            Nuevo usuario
          </Button>
        }
      />
      <Card className="overflow-hidden">
        {users.isPending ? (
          <div className="space-y-3 p-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : users.isError ? (
          <ErrorState message={users.error.message} onRetry={() => users.refetch()} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-stone-200/80 text-left text-xs font-medium text-stone-500">
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Usuario
                  </th>
                  <th scope="col" className="px-4 py-2.5 font-medium">
                    Rol
                  </th>
                  <th scope="col" className="hidden px-4 py-2.5 font-medium lg:table-cell">
                    Departamento
                  </th>
                  <th scope="col" className="hidden px-4 py-2.5 font-medium md:table-cell">
                    WhatsApp
                  </th>
                  <th scope="col" className="hidden px-4 py-2.5 font-medium sm:table-cell">
                    Alta
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium">
                    Acceso
                  </th>
                </tr>
              </thead>
              <tbody>
                {users.data.map((u) => {
                  const self = u.id === me.id
                  return (
                    <tr key={u.id} className={cn('border-b border-stone-100 last:border-0', u.active ? '' : 'bg-stone-50/60')}>
                      <td className="px-4 py-3">
                        <div className={cn('flex items-center gap-3', u.active ? '' : 'opacity-60')}>
                          <Avatar name={u.name} className="size-8" />
                          <div>
                            <p className="font-medium text-stone-900">
                              {u.name}{' '}
                              {u.department && (
                                <span className="font-normal text-stone-500">({DEPARTMENT_LABELS[u.department]})</span>
                              )}{' '}
                              {self && <span className="text-xs font-normal text-stone-400">(usted)</span>}
                            </p>
                            <p className="text-xs text-stone-500">{u.email}</p>
                            {u.pending && (
                              <span className="mt-1 inline-block rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                                Solicitud pendiente
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <NativeSelect
                          aria-label={`Rol de ${u.name}`}
                          value={u.role}
                          disabled={self}
                          onChange={(ev) => update.mutate({ id: u.id, role: ev.target.value as Role })}
                          className="h-8 w-40"
                        >
                          {ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </option>
                          ))}
                        </NativeSelect>
                      </td>
                      <td className="hidden px-4 py-3 lg:table-cell">
                        <NativeSelect
                          aria-label={`Departamento de ${u.name}`}
                          value={u.department ?? ''}
                          onChange={(ev) => update.mutate({ id: u.id, department: (ev.target.value || null) as Department | null })}
                          className="h-8 w-48"
                        >
                          <option value="">Sin departamento</option>
                          {DEPARTMENTS.map((d) => (
                            <option key={d} value={d}>
                              {DEPARTMENT_LABELS[d]}
                            </option>
                          ))}
                        </NativeSelect>
                      </td>
                      <td className="hidden px-4 py-3 align-top md:table-cell">
                        <WhatsappInput user={u} onSave={(whatsapp) => update.mutate({ id: u.id, whatsapp })} />
                      </td>
                      <td className="hidden px-4 py-3 text-stone-500 sm:table-cell">{formatDate(u.createdAt)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          {u.pending ? (
                            <>
                              <Button size="sm" onClick={() => update.mutate({ id: u.id, active: true })}>
                                <Check />
                                Aprobar
                              </Button>
                              <Button variant="secondary" size="sm" onClick={() => setToDelete(u)}>
                                <X />
                                Rechazar
                              </Button>
                            </>
                          ) : (
                            <>
                              {u.active && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  disabled={createResetLink.isPending}
                                  onClick={() => createResetLink.mutate(u)}
                                  aria-label={`Restablecer contraseña de ${u.name}`}
                                  title="Restablecer contraseña"
                                  className="text-stone-400 hover:text-stone-700"
                                >
                                  <KeyRound />
                                </Button>
                              )}
                              <Button
                                variant={u.active ? 'secondary' : 'primary'}
                                size="sm"
                                disabled={self}
                                onClick={() => update.mutate({ id: u.id, active: u.active === false })}
                              >
                                {u.active ? 'Desactivar' : 'Activar'}
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                disabled={self}
                                onClick={() => setToDelete(u)}
                                aria-label={`Eliminar a ${u.name}`}
                                title="Eliminar usuario"
                                className="text-stone-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <NewUserDialog open={open} onOpenChange={setOpen} />
      <ResetLinkDialog reset={resetLink} onClose={() => setResetLink(null)} />
      <Dialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={toDelete?.pending ? 'Rechazar solicitud' : 'Eliminar usuario'}
        description={
          toDelete
            ? `Se eliminara a ${toDelete.name} (${toDelete.email}). Esta accion no se puede deshacer.`
            : ''
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setToDelete(null)}>
              Cancelar
            </Button>
            <Button variant="danger" disabled={remove.isPending} onClick={() => toDelete && remove.mutate(toDelete.id)}>
              {toDelete?.pending ? 'Rechazar' : 'Eliminar'}
            </Button>
          </>
        }
      >
        {toDelete?.pending ? (
          <p className="text-sm text-stone-600">
            La solicitud se descarta y el correo queda libre para que la persona vuelva a pedir acceso si fue un error.
          </p>
        ) : (
          <p className="text-sm text-stone-600">
            Sus leads quedaran <strong>sin responsable</strong> para que los reasigne, y la bitacora conserva lo que hizo.
            Si solo debe dejar de entrar, mejor desactivelo.
          </p>
        )}
      </Dialog>
    </>
  )
}
