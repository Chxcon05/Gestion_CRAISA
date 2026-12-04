import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { ErrorState, PageHeader } from '@/components/states'
import { useCatalogs } from '@/features/leads/hooks'

function useCatalogMutation<V>(fn: (v: V) => Promise<unknown>, done: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['catalogs'] })
      toast.success(done)
    },
    onError: (e) => toast.error(e.message),
  })
}

function InlineAdd({ placeholder, onAdd }: { placeholder: string; onAdd: (name: string) => Promise<unknown> }) {
  const [name, setName] = useState('')
  const valid = name.trim().length >= 2
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (valid === false) return
    await onAdd(name.trim())
    setName('')
  }
  return (
    <form onSubmit={submit} className="flex gap-2">
      <Input
        aria-label={placeholder}
        placeholder={placeholder}
        value={name}
        onChange={(e) => setName(e.target.value)}
        className="h-8"
      />
      <Button type="submit" size="sm" variant="secondary" disabled={valid === false}>
        <Plus />
        Agregar
      </Button>
    </form>
  )
}

function Toggle({ active, onClick }: { active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={active ? 'Clic para desactivar' : 'Clic para activar'}
      className={cn(
        'rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset',
        active ? 'bg-lime-soft text-lime-ink ring-lime-brand/40' : 'bg-stone-100 text-stone-500 ring-stone-400/20',
      )}
    >
      {active ? 'Activo' : 'Inactivo'}
    </button>
  )
}

function EditableName({
  name,
  label,
  onSave,
  children,
}: {
  name: string
  label: string
  onSave: (name: string) => Promise<unknown>
  children: (startEdit: () => void) => ReactNode
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const editing = draft !== null
  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])
  if (draft === null) return children(() => setDraft(name))
  const valid = draft.trim().length >= 2
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (valid === false) return
    if (draft.trim() !== name) await onSave(draft.trim())
    setDraft(null)
  }
  // El error ya lo muestra el toast de la mutacion; el catch solo evita el rechazo sin manejar
  // y deja el campo abierto para corregir el nombre.
  return (
    <form onSubmit={(e) => void submit(e).catch(() => {})} className="flex min-w-0 flex-1 items-center gap-1">
      <Input
        ref={inputRef}
        aria-label={label}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setDraft(null)}
        className="h-8 min-w-0 flex-1"
      />
      <Button type="submit" variant="ghost" size="icon" className="size-8" disabled={valid === false} aria-label="Guardar nombre" title="Guardar">
        <Check />
      </Button>
      <Button type="button" variant="ghost" size="icon" className="size-8" onClick={() => setDraft(null)} aria-label="Cancelar edicion" title="Cancelar">
        <X />
      </Button>
    </form>
  )
}

function RowActions({ name, onEdit, onDelete }: { name: string; onEdit: () => void; onDelete: () => void }) {
  return (
    <>
      <Button variant="ghost" size="icon" className="size-7 text-stone-400" onClick={onEdit} aria-label={`Renombrar ${name}`} title="Renombrar">
        <Pencil />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        className="size-7 text-stone-400 hover:bg-red-50 hover:text-red-600"
        onClick={onDelete}
        aria-label={`Eliminar ${name}`}
        title="Eliminar"
      >
        <Trash2 />
      </Button>
    </>
  )
}

type Pending = { kind: 'line'; id: string; name: string; products: number } | { kind: 'product'; id: string; name: string }

export function ProductsPage() {
  const [toDelete, setToDelete] = useState<Pending | null>(null)
  const catalogs = useCatalogs()
  const addLine = useCatalogMutation(
    (name: string) => api('/catalogs/lines', { method: 'POST', json: { name } }),
    'Linea agregada',
  )
  const patchLine = useCatalogMutation(
    ({ id, ...data }: { id: string; active?: boolean; name?: string }) =>
      api(`/catalogs/lines/${id}`, { method: 'PATCH', json: data }),
    'Linea actualizada',
  )
  const addProduct = useCatalogMutation(
    (v: { name: string; businessLineId: string }) => api('/catalogs/products', { method: 'POST', json: v }),
    'Producto agregado',
  )
  const patchProduct = useCatalogMutation(
    ({ id, ...data }: { id: string; active?: boolean; name?: string }) =>
      api(`/catalogs/products/${id}`, { method: 'PATCH', json: data }),
    'Producto actualizado',
  )
  const remove = useCatalogMutation(
    (p: Pending) => api(`/catalogs/${p.kind === 'line' ? 'lines' : 'products'}/${p.id}`, { method: 'DELETE' }),
    'Eliminado',
  )

  return (
    <>
      <PageHeader
        title="Productos"
        description="Lo que el cliente puede consultar, agrupado por linea de negocio. Es la lista que aparece al registrar o editar un lead; desactivar una opcion la oculta sin cambiar los leads que ya la tienen, y solo se puede eliminar si ningun lead la usa."
      />
      {catalogs.isPending ? (
        <div className="grid gap-6 md:grid-cols-2">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      ) : catalogs.isError ? (
        <Card>
          <ErrorState message={catalogs.error.message} onRetry={() => catalogs.refetch()} />
        </Card>
      ) : (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Nueva linea de negocio</CardTitle>
                <CardDescription>Agrupa productos afines, por ejemplo Agricola o Construccion. Cada linea tiene su propia tarjeta abajo.</CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <InlineAdd placeholder="Nombre de la linea" onAdd={(name) => addLine.mutateAsync(name)} />
            </CardContent>
          </Card>
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {catalogs.data.lines.map((line) => {
              const products = catalogs.data.products.filter((p) => p.businessLineId === line.id)
              return (
                <Card key={line.id} className={cn(line.active ? '' : 'opacity-70')}>
                  <CardHeader className="items-center">
                    <EditableName
                      name={line.name}
                      label={`Nuevo nombre de ${line.name}`}
                      onSave={(name) => patchLine.mutateAsync({ id: line.id, name })}
                    >
                      {(edit) => (
                        <div className="flex min-w-0 flex-1 items-center gap-1">
                          <CardTitle className="truncate">{line.name}</CardTitle>
                          <RowActions
                            name={line.name}
                            onEdit={edit}
                            onDelete={() => setToDelete({ kind: 'line', id: line.id, name: line.name, products: products.length })}
                          />
                        </div>
                      )}
                    </EditableName>
                    <Toggle active={line.active} onClick={() => patchLine.mutate({ id: line.id, active: line.active === false })} />
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {products.length === 0 ? (
                      <p className="text-sm text-stone-500">Sin productos.</p>
                    ) : (
                      <ul className="divide-y divide-stone-100">
                        {products.map((p) => (
                          <li key={p.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                            <EditableName
                              name={p.name}
                              label={`Nuevo nombre de ${p.name}`}
                              onSave={(name) => patchProduct.mutateAsync({ id: p.id, name })}
                            >
                              {(edit) => (
                                <div className="flex min-w-0 flex-1 items-center gap-1">
                                  <span className={cn('truncate', p.active ? 'text-stone-800' : 'text-stone-400 line-through')}>
                                    {p.name}
                                  </span>
                                  <RowActions
                                    name={p.name}
                                    onEdit={edit}
                                    onDelete={() => setToDelete({ kind: 'product', id: p.id, name: p.name })}
                                  />
                                </div>
                              )}
                            </EditableName>
                            <Toggle
                              active={p.active}
                              onClick={() => patchProduct.mutate({ id: p.id, active: p.active === false })}
                            />
                          </li>
                        ))}
                      </ul>
                    )}
                    <InlineAdd
                      placeholder="Nuevo producto"
                      onAdd={(name) => addProduct.mutateAsync({ name, businessLineId: line.id })}
                    />
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      )}
      <Dialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={toDelete?.kind === 'line' ? 'Eliminar linea de negocio' : 'Eliminar producto'}
        description={
          toDelete?.kind === 'line'
            ? `Se eliminara la linea ${toDelete.name}${toDelete.products ? ` con sus ${toDelete.products} productos` : ''}. Esta accion no se puede deshacer.`
            : toDelete
              ? `Se eliminara el producto ${toDelete.name}. Esta accion no se puede deshacer.`
              : ''
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setToDelete(null)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={remove.isPending}
              onClick={() => toDelete && remove.mutate(toDelete, { onSettled: () => setToDelete(null) })}
            >
              Eliminar
            </Button>
          </>
        }
      >
        <p className="text-sm text-stone-600">
          Si algun lead {toDelete?.kind === 'product' ? 'lo' : 'la'} usa no se podra eliminar: en ese caso
          desactive{toDelete?.kind === 'product' ? 'lo' : 'la'}, asi se oculta de las listas sin tocar esos leads.
        </p>
      </Dialog>
    </>
  )
}
