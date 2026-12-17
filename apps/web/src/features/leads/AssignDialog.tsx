import { useState } from 'react'
import { toast } from 'sonner'
import type { LeadDetail, UserRef } from '@craisa/shared'
import { api, ApiError } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { InterestFields, useInterest } from './InterestFields'
import { useLeadMutation } from './hooks'

// Poner el primer responsable pasa el lead a Asignado, y para avanzar hay que saber que busca el cliente.
export function AssignDialog({ lead, assignee, onClose }: { lead: LeadDetail; assignee: UserRef; onClose: () => void }) {
  const interest = useInterest(lead)
  const [tried, setTried] = useState(false)
  const [error, setError] = useState<string>()
  const save = useLeadMutation(() =>
    api<LeadDetail>(`/leads/${lead.code}`, { method: 'PATCH', json: { assignedToId: assignee.id, ...interest.patch } }),
  )

  const submit = async () => {
    setTried(true)
    if (Object.keys(interest.errors).length > 0) return
    try {
      await save.mutateAsync(undefined)
      toast.success(`Lead asignado a ${assignee.name}`)
      onClose()
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'No se pudo asignar')
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Asignar responsable"
      description={`${lead.code} - ${lead.contactName}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={save.isPending}>
            {save.isPending ? 'Guardando...' : 'Asignar'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-stone-600">
          Antes de asignarlo a <strong>{assignee.name}</strong>, indique que le interesa al cliente.
        </p>
        <InterestFields errors={tried ? interest.errors : {}} interest={interest} />
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
