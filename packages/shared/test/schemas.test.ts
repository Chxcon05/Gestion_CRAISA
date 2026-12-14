import { describe, expect, it } from 'vitest'
import {
  leadCreateSchema,
  leadFiltersSchema,
  maskWhatsapp,
  maskWhatsappLocal,
  registerSchema,
  statusChangeSchema,
  userUpdateSchema,
  webIngestSchema,
  whatsappLocal,
  whatsappLocalSchema,
} from '../src/index.ts'

const valid = {
  entryDate: '2026-11-01',
  contactName: 'Ana Rodriguez',
  phone: '8888-1234',
  channel: 'WHATSAPP',
  businessLineId: 'line1',
  description: 'Consulta por tractor de 75 HP',
  assignedToId: 'user1',
}

describe('leadCreateSchema', () => {
  it('acepta un lead valido y aplica valores por defecto', () => {
    const r = leadCreateSchema.parse(valid)
    expect(r.status).toBe('NUEVO')
    expect(r.email).toBeNull()
    expect(r.company).toBeNull()
  })

  it('exige telefono o correo', () => {
    const r = leadCreateSchema.safeParse({ ...valid, phone: '' })
    expect(r.success).toBe(false)
    expect(r.error?.issues[0]?.path).toEqual(['phone'])
  })

  it('acepta solo correo y lo normaliza', () => {
    const r = leadCreateSchema.parse({ ...valid, phone: '', email: 'Ana@Finca.CR' })
    expect(r.email).toBe('ana@finca.cr')
  })

  it('rechaza canal desconocido y campos obligatorios vacios', () => {
    const r = leadCreateSchema.safeParse({ ...valid, channel: 'TIKTOK', contactName: '', description: '' })
    expect(r.success).toBe(false)
    const paths = r.error?.issues.map((i) => i.path[0])
    expect(paths).toEqual(expect.arrayContaining(['channel', 'contactName', 'description']))
  })

  it('exige motivo cuando el estado es perdido', () => {
    expect(leadCreateSchema.safeParse({ ...valid, status: 'PERDIDO' }).success).toBe(false)
    expect(leadCreateSchema.safeParse({ ...valid, status: 'PERDIDO', lossReason: 'Precio' }).success).toBe(true)
  })

  it('no aplica no pide motivo pero tampoco admite proxima accion', () => {
    expect(leadCreateSchema.safeParse({ ...valid, status: 'NO_APLICA' }).success).toBe(true)
    const r = leadCreateSchema.safeParse({ ...valid, status: 'NO_APLICA', nextAction: 'Llamar' })
    expect(r.error?.issues[0]?.message).toBe('Un lead que no aplica no lleva proxima accion')
  })

  it('cliente no respondio no pide motivo pero tampoco admite proxima accion', () => {
    expect(leadCreateSchema.safeParse({ ...valid, status: 'NO_RESPONDIO' }).success).toBe(true)
    const r = leadCreateSchema.safeParse({ ...valid, status: 'NO_RESPONDIO', nextAction: 'Llamar' })
    expect(r.error?.issues[0]?.message).toBe('Un lead sin respuesta del cliente no lleva proxima accion')
  })

  it('exige descripcion de la proxima accion si hay fecha', () => {
    const r = leadCreateSchema.safeParse({ ...valid, nextActionAt: '2026-11-20' })
    expect(r.success).toBe(false)
  })
})

describe('statusChangeSchema', () => {
  it('exige motivo para perdido', () => {
    expect(statusChangeSchema.safeParse({ status: 'PERDIDO' }).success).toBe(false)
    expect(statusChangeSchema.safeParse({ status: 'GANADO' }).success).toBe(true)
    expect(statusChangeSchema.safeParse({ status: 'NO_APLICA' }).success).toBe(true)
    expect(statusChangeSchema.safeParse({ status: 'NO_RESPONDIO' }).success).toBe(true)
  })
})

describe('leadFiltersSchema', () => {
  it('parsea arrays separados por coma y valores por defecto', () => {
    const f = leadFiltersSchema.parse({ status: 'NUEVO,GANADO', channel: ['FERIA'] })
    expect(f.status).toEqual(['NUEVO', 'GANADO'])
    expect(f.channel).toEqual(['FERIA'])
    expect(f.page).toBe(1)
    expect(f.sort).toBe('entryDate')
  })

  it('rechaza estados desconocidos', () => {
    expect(leadFiltersSchema.safeParse({ status: 'CERRADO' }).success).toBe(false)
  })
})

describe('webIngestSchema', () => {
  const web = { contactName: 'Ana Web', email: 'ana@web.cr', message: 'Hola' }

  it('acepta el formulario sin empresa ni telefono', () => {
    expect(webIngestSchema.parse(web)).toMatchObject({ company: null, phone: null, message: 'Hola' })
  })

  it('rechaza el campo trampa lleno y la falta de contacto', () => {
    expect(webIngestSchema.safeParse({ ...web, website: 'x' }).success).toBe(false)
    expect(webIngestSchema.safeParse({ ...web, email: '' }).success).toBe(false)
  })
})

describe('WhatsApp del usuario', () => {
  const whatsapp = (v: string) => userUpdateSchema.safeParse({ whatsapp: v })

  it('deja solo digitos y antepone 506 a un numero local', () => {
    expect(whatsapp('8888-7777').data?.whatsapp).toBe('50688887777')
    expect(whatsapp('+1 (415) 555-0100').data?.whatsapp).toBe('14155550100')
  })

  it('vacio borra el numero y uno incompleto se rechaza', () => {
    expect(whatsapp('').data?.whatsapp).toBeNull()
    expect(whatsapp('8888').success).toBe(false)
  })

  it('acepta el numero ya formateado y rechaza uno de Costa Rica con digitos de mas o de menos', () => {
    expect(whatsapp('+506 8888-7777').data?.whatsapp).toBe('50688887777')
    expect(whatsapp('5068888777').error?.issues[0]?.message).toBe('Un numero de Costa Rica lleva 8 digitos despues del 506')
    expect(whatsapp('+506 8888-77770').success).toBe(false)
    expect(whatsapp('8888-777a').success).toBe(false)
  })

  it('junto al +506 fijo se muestra solo la parte local', () => {
    expect(whatsappLocal('50688887777')).toBe('8888-7777')
    expect(whatsappLocal('14155550100')).toBe('+14155550100')
    expect(whatsappLocal(null)).toBe('')
  })
})

describe('WhatsApp con el +506 fijo (Usuarios)', () => {
  const local = (v: string) => whatsappLocalSchema.safeParse(v)

  it('acepta los 8 digitos y vacio borra el numero', () => {
    expect(local('8888-7777').data).toBe('50688887777')
    expect(local('').data).toBeNull()
  })

  it('rechaza un numero incompleto o con codigo de pais', () => {
    for (const v of ['8888-777', '50688887777', '+1 415 555 0100']) {
      expect(local(v).error?.issues[0]?.message).toBe('Ingrese los 8 digitos del numero')
    }
  })

  it('la mascara arma xxxx-xxxx y quita un 506 pegado', () => {
    expect(maskWhatsappLocal('88887')).toBe('8888-7')
    expect(maskWhatsappLocal('8888-')).toBe('8888')
    expect(maskWhatsappLocal('+506 8888-7777')).toBe('8888-7777')
    expect(maskWhatsappLocal('5061-2345')).toBe('5061-2345')
  })
})

describe('registro de vendedores', () => {
  const base = { name: 'Laura Vega', password: 'Ventas2026', department: 'CONSTRUCCION', whatsapp: '+506 8888-7777' }

  it('acepta el correo de la empresa y lo normaliza', () => {
    const r = registerSchema.safeParse({ ...base, email: ' Laura.Vega@CRAISA.com ' })
    expect(r.data?.email).toBe('laura.vega@craisa.com')
  })

  it('rechaza correos de otro dominio, aunque lo contengan', () => {
    expect(registerSchema.safeParse({ ...base, email: 'laura@gmail.com' }).success).toBe(false)
    expect(registerSchema.safeParse({ ...base, email: 'laura@craisa.com.evil.cr' }).success).toBe(false)
    expect(registerSchema.safeParse({ ...base, email: 'laura@notcraisa.com' }).success).toBe(false)
  })

  it('exige uno de los departamentos', () => {
    const email = 'laura@craisa.com'
    for (const department of [undefined, null, '', 'VENTAS']) {
      const r = registerSchema.safeParse({ ...base, email, department })
      expect(r.error?.issues[0]?.message).toBe('Elija su departamento')
    }
  })

  it('exige el telefono empresarial y lo normaliza', () => {
    const email = 'laura@craisa.com'
    expect(registerSchema.safeParse({ ...base, email }).data?.whatsapp).toBe('50688887777')
    for (const whatsapp of ['', '   ', null, undefined]) {
      const r = registerSchema.safeParse({ ...base, email, whatsapp })
      expect(r.error?.issues[0]?.message).toBe('Ingrese su telefono empresarial')
    }
  })

  it('solo acepta el telefono con el formato +506 xxxx-xxxx', () => {
    const email = 'laura@craisa.com'
    for (const whatsapp of ['8888-7777', '88887777', '50688887777', '+50688887777', '+506 8888 7777', '+506 8888-777']) {
      const r = registerSchema.safeParse({ ...base, email, whatsapp })
      expect(r.error?.issues[0]?.message).toBe('Use el formato +506 8888-7777')
    }
  })
})

describe('mascara del WhatsApp en el registro', () => {
  it('arma el formato mientras se teclea', () => {
    expect(maskWhatsapp('8')).toBe('+506 8')
    expect(maskWhatsapp('+506 88887')).toBe('+506 8888-7')
    expect(maskWhatsapp('+506 8888-77770')).toBe('+506 8888-7777')
  })

  it('al borrar no deja el prefijo solo ni el guion colgando', () => {
    expect(maskWhatsapp('+506 ')).toBe('')
    expect(maskWhatsapp('+506 8888-')).toBe('+506 8888')
  })

  it('acepta un numero pegado con o sin codigo de pais', () => {
    expect(maskWhatsapp('8888 7777')).toBe('+506 8888-7777')
    expect(maskWhatsapp('50688887777')).toBe('+506 8888-7777')
    expect(maskWhatsapp('+506 8888-7777')).toBe('+506 8888-7777')
    expect(maskWhatsapp('abc')).toBe('')
  })
})
