import { useState, type ReactNode } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  User,
} from 'lucide-react'
import { CORPORATE_DOMAIN, DEPARTMENT_LABELS, DEPARTMENTS, maskWhatsapp, registerSchema } from '@craisa/shared'
import type { z } from 'zod'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { AuthShell, inputClass } from './AuthShell'

type Values = z.input<typeof registerSchema>
type Data = z.output<typeof registerSchema>

function AuthField(props: { id: string; label: string; icon: ReactNode; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={props.id} className="block text-[13px] font-medium text-stone-700">
        {props.label}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-stone-400 [&_svg]:size-4">
          {props.icon}
        </span>
        {props.children}
      </div>
      {props.error ? (
        <p id={`${props.id}-error`} className="text-xs font-medium text-red-600">
          {props.error}
        </p>
      ) : (
        props.hint && <p className="text-xs text-stone-500">{props.hint}</p>
      )}
    </div>
  )
}

export function RegisterPage() {
  const [showPassword, setShowPassword] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const {
    getValues,
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values, unknown, Data>({ resolver: zodResolver(registerSchema) })
  const whatsappField = register('whatsapp')

  const onSubmit = handleSubmit(async (values) => {
    try {
      // El numero va como se escribio: el API exige el formato +506 y el valor ya normalizado no lo cumple.
      await api('/auth/register', { method: 'POST', json: { ...values, whatsapp: getValues('whatsapp') } })
      setSentTo(values.email)
    } catch (e) {
      setError('root', { message: e instanceof Error ? e.message : 'No se pudo enviar la solicitud' })
    }
  })

  const a11y = (name: keyof Values) => ({
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': errors[name] ? `reg-${name}-error` : undefined,
  })

  if (sentTo) {
    return (
      <AuthShell>
        <CheckCircle2 className="size-10 text-emerald-600" />
        <h1 className="mt-4 text-[2rem] leading-tight font-semibold tracking-tight text-stone-900">Solicitud enviada</h1>
        <p className="mt-2 text-sm text-stone-500">
          Un administrador debe aprobar la cuenta <span className="font-medium text-stone-700">{sentTo}</span>. Cuando la
          active podra ingresar con la contraseña que eligio.
        </p>
        <Button asChild size="lg" variant="secondary" className="mt-8 w-full">
          <Link to="/login">
            <ArrowLeft />
            Volver a iniciar sesion
          </Link>
        </Button>
      </AuthShell>
    )
  }

  return (
    <AuthShell>
      <p className="text-sm font-medium text-brand-700">Gestion de leads comerciales</p>
      <h1 className="mt-2 text-[2rem] leading-tight font-semibold tracking-tight text-stone-900">Solicitar acceso</h1>
      <p className="mt-2 text-sm text-stone-500">
        Complete sus datos. Un administrador revisara la solicitud antes de que pueda ingresar.
      </p>

      <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
        <AuthField id="reg-name" label="Nombre completo" icon={<User />} error={errors.name?.message}>
          <input id="reg-name" autoComplete="name" className={inputClass} {...a11y('name')} {...register('name')} />
        </AuthField>

        <AuthField id="reg-email" label="Correo corporativo" icon={<Mail />} error={errors.email?.message}>
          <input
            id="reg-email"
            type="email"
            autoComplete="username"
            placeholder={`nombre@${CORPORATE_DOMAIN}`}
            className={inputClass}
            {...a11y('email')}
            {...register('email')}
          />
        </AuthField>

        <AuthField id="reg-department" label="Departamento" icon={<Building2 />} error={errors.department?.message}>
          <select
            id="reg-department"
            defaultValue=""
            className={cn(inputClass, 'appearance-none pr-10')}
            {...a11y('department')}
            {...register('department')}
          >
            <option value="">Seleccione su departamento</option>
            {DEPARTMENTS.map((d) => (
              <option key={d} value={d}>
                {DEPARTMENT_LABELS[d]}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-stone-400" />
        </AuthField>

        <AuthField
          id="reg-whatsapp"
          label="WhatsApp empresarial"
          icon={<Phone />}
          error={errors.whatsapp?.message}
          hint="Use el numero de telefono de la empresa. Aqui le llegara el aviso de cada lead asignado."
        >
          <input
            id="reg-whatsapp"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            maxLength={14}
            placeholder="+506 8888-7777"
            className={inputClass}
            {...a11y('whatsapp')}
            {...whatsappField}
            onChange={(ev) => {
              ev.target.value = maskWhatsapp(ev.target.value)
              void whatsappField.onChange(ev)
            }}
          />
        </AuthField>

        <AuthField
          id="reg-password"
          label="Contraseña"
          icon={<Lock />}
          error={errors.password?.message}
          hint="Minimo 8 caracteres, con letras y numeros."
        >
          <input
            id="reg-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="new-password"
            className={cn(inputClass, 'pr-11')}
            {...a11y('password')}
            {...register('password')}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-pressed={showPassword}
            aria-label={showPassword ? 'Ocultar clave' : 'Mostrar clave'}
            title={showPassword ? 'Ocultar' : 'Mostrar'}
            className="absolute top-1/2 right-1.5 flex size-7 -translate-y-1/2 items-center justify-center rounded text-stone-400 hover:bg-stone-100 hover:text-stone-600"
          >
            {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </AuthField>

        {errors.root && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
          >
            <AlertCircle className="mt-0.5 size-4 shrink-0" />
            <span>{errors.root.message}</span>
          </div>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Enviando...' : 'Enviar solicitud'}
          {isSubmitting ? null : <ArrowRight />}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-stone-500">
        Ya tiene cuenta?{' '}
        <Link to="/login" className="font-medium text-brand-700 hover:underline">
          Iniciar sesion
        </Link>
      </p>
    </AuthShell>
  )
}
