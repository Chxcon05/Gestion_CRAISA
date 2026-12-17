import { useState } from 'react'
import { INTEREST_OPTIONAL_STATUSES, interestErrors, type Catalogs, type LeadListItem, type LeadStatus } from '@craisa/shared'
import { Field } from '@/components/ui/field'
import { NativeSelect } from '@/components/ui/input'
import { useCatalogs } from './hooks'

type LeadInterest = Pick<LeadListItem, 'businessLine' | 'product'>

function errorsFor(catalogs: Catalogs | undefined, lineId: string, productId: string) {
  // Sin catalogo no se puede saber que falta: decide el API, que aplica la misma regla.
  if (!catalogs) return {}
  return interestErrors({
    hasProducts: catalogs.products.some((p) => p.businessLineId === lineId && p.active),
    productId: productId || null,
    unclassified: lineId === catalogs.unclassifiedLineId,
  })
}

/** Si pasar este lead a ese estado exige elegir antes linea o producto. */
export function needsInterest(catalogs: Catalogs | undefined, lead: LeadInterest, to: LeadStatus) {
  if (INTEREST_OPTIONAL_STATUSES.includes(to)) return false
  return Object.keys(errorsFor(catalogs, lead.businessLine.id, lead.product?.id ?? '')).length > 0
}

export function useInterest(lead: LeadInterest) {
  const catalogs = useCatalogs()
  const [lineId, setLineId] = useState(lead.businessLine.id)
  const [productId, setProductId] = useState(lead.product?.id ?? '')
  const changed = lineId !== lead.businessLine.id || productId !== (lead.product?.id ?? '')
  return {
    catalogs: catalogs.data,
    errors: errorsFor(catalogs.data, lineId, productId),
    lineId,
    // Solo lo que cambio: el API rechaza una linea inactiva aunque sea la que el lead ya tenia.
    patch: changed ? { ...(lineId !== lead.businessLine.id && { businessLineId: lineId }), productId } : {},
    productId,
    setLine: (id: string) => {
      setLineId(id)
      setProductId('')
    },
    setProduct: setProductId,
  }
}

interface Props {
  errors: { businessLineId?: string; productId?: string }
  interest: ReturnType<typeof useInterest>
}

export function InterestFields({ errors, interest }: Props) {
  const { catalogs, lineId, productId } = interest
  // "Sin clasificar" no se ofrece: elegirla seria no elegir.
  const unclassified = lineId === catalogs?.unclassifiedLineId
  const lines = (catalogs?.lines ?? []).filter((l) => (l.active || l.id === lineId) && l.id !== catalogs?.unclassifiedLineId)
  const products = (catalogs?.products ?? []).filter((p) => p.businessLineId === lineId && (p.active || p.id === productId))
  const noProducts = !unclassified && products.length === 0

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Linea de negocio" htmlFor="interestLine" required error={errors.businessLineId}>
        <NativeSelect
          id="interestLine"
          value={unclassified ? '' : lineId}
          disabled={!catalogs}
          aria-invalid={Boolean(errors.businessLineId)}
          aria-describedby={errors.businessLineId ? 'interestLine-error' : undefined}
          onChange={(e) => interest.setLine(e.target.value)}
        >
          <option value="" disabled>
            Seleccione...
          </option>
          {lines.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field
        label="Producto de interes"
        htmlFor="interestProduct"
        required={!noProducts}
        error={errors.productId}
        hint={unclassified ? 'Elija primero la linea' : catalogs && noProducts ? 'Esta linea no tiene productos' : undefined}
      >
        <NativeSelect
          id="interestProduct"
          value={productId}
          disabled={!catalogs || unclassified || noProducts}
          aria-invalid={Boolean(errors.productId)}
          aria-describedby={errors.productId ? 'interestProduct-error' : undefined}
          onChange={(e) => interest.setProduct(e.target.value)}
        >
          <option value="" disabled>
            Seleccione...
          </option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </NativeSelect>
      </Field>
    </div>
  )
}
