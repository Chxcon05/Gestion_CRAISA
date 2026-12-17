import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useLocation, useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { AlertCircle, ArrowRight, Clock, Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { ROLE_LABELS, loginSchema, type Role, type SessionUser } from '@craisa/shared'
import type { z } from 'zod'
import { markActivity } from '@/lib/activity'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/states'
import { AuthShell, inputClass } from './AuthShell'

type Values = z.input<typeof loginSchema>

// Solo en desarrollo: son las cuentas ficticias del seed. La build de produccion elimina este bloque.
const DEMO_ACCOUNTS: { email: string; name: string; role: Role }[] = [
  { email: 'admin@craisa.test', name: 'Admin CRAISA', role: 'ADMIN' },
  { email: 'carlos.mora@craisa.test', name: 'Carlos Mora', role: 'VENDEDOR' },
]
const DEMO_PASSWORD = 'Craisa2026!'

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const qc = useQueryClient()
  const state = location.state as { from?: string; idle?: boolean } | null
  const [showPassword, setShowPassword] = useState(false)
  const [forgot, setForgot] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(loginSchema) })

  const onSubmit = handleSubmit(async (values) => {
    try {
      const user = await api<SessionUser>('/auth/login', { method: 'POST', json: values })
      // Antes de entrar: con la marca vieja, la sesion nueva se cerraria de inmediato por inactividad.
      markActivity()
      qc.setQueryData(['me'], user)
      const from = state?.from
      navigate(from && from !== '/login' ? from : '/', { replace: true })
    } catch (e) {
      setError('root', { message: e instanceof Error ? e.message : 'No se pudo iniciar sesion' })
    }
  })

  const fillDemo = (email: string) => {
    setValue('email', email)
    setValue('password', DEMO_PASSWORD)
    clearErrors()
  }

  return (
    <AuthShell>
      <p className="text-sm font-medium text-brand-700">Gestion de leads comerciales</p>
      <h1 className="mt-2 text-[2rem] leading-tight font-semibold tracking-tight text-stone-900">Iniciar sesion</h1>
      <p className="mt-2 text-sm text-stone-500">Ingrese con su cuenta corporativa para dar seguimiento a sus leads.</p>

      {state?.idle && (
        <output
          className="mt-6 flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-800"
        >
          <Clock className="mt-0.5 size-4 shrink-0" />
          <span>La sesion se cerro por inactividad. Ingrese de nuevo para continuar donde estaba.</span>
        </output>
      )}

      <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
        <div className="space-y-1.5">
          <label htmlFor="email" className="block text-[13px] font-medium text-stone-700">
            Correo
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-stone-400" />
            <input
              id="email"
              type="email"
              autoComplete="username"
              placeholder="nombre@craisa.com"
              className={inputClass}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'email-error' : undefined}
              {...register('email')}
            />
          </div>
          {errors.email && (
            <p id="email-error" className="text-xs font-medium text-red-600">
              {errors.email.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="password" className="block text-[13px] font-medium text-stone-700">
              Contraseña
            </label>
            <button
              type="button"
              onClick={() => setForgot((v) => !v)}
              aria-expanded={forgot}
              aria-controls="forgot-help"
              className="text-xs font-medium text-brand-700 hover:underline"
            >
              Olvido su contraseña?
            </button>
          </div>
          {/* Sin correo de envio todavia, el enlace lo genera el admin en Usuarios y lo hace llegar. */}
          {forgot && (
            <p id="forgot-help" className="rounded-md bg-stone-50 px-3 py-2 text-xs text-stone-600">
              Pida a un administrador un enlace para restablecerla. Con ese enlace usted mismo elige la contraseña nueva.
            </p>
          )}
          <div className="relative">
            <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-stone-400" />
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              className={cn(inputClass, 'pr-11')}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'password-error' : undefined}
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
          </div>
          {errors.password && (
            <p id="password-error" className="text-xs font-medium text-red-600">
              {errors.password.message}
            </p>
          )}
        </div>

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
          {isSubmitting ? 'Ingresando...' : 'Ingresar'}
          {isSubmitting ? null : <ArrowRight />}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-stone-500">
        No tiene cuenta?{' '}
        <Link to="/registro" className="font-medium text-brand-700 hover:underline">
          Solicitar acceso
        </Link>
      </p>

      {import.meta.env.DEV && (
        <div className="mt-10">
          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-stone-200" />
            <span className="text-xs font-medium text-stone-400">Cuentas de demostracion</span>
            <span className="h-px flex-1 bg-stone-200" />
          </div>
          <ul className="mt-4 space-y-2">
            {DEMO_ACCOUNTS.map((a) => (
              <li key={a.email}>
                <button
                  type="button"
                  onClick={() => fillDemo(a.email)}
                  className="flex w-full items-center gap-3 rounded-md border border-stone-200 px-3 py-2.5 text-left transition-colors hover:border-stone-300 hover:bg-stone-50"
                >
                  <Avatar name={a.name} className="size-8" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-stone-900">{ROLE_LABELS[a.role]}</span>
                    <span className="block truncate text-xs text-stone-500">{a.email}</span>
                  </span>
                  <span className="text-xs font-medium text-brand-700">Usar</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-center text-xs text-stone-400">
            Contraseña de todas: <span className="font-mono text-stone-600">{DEMO_PASSWORD}</span>
          </p>
        </div>
      )}
    </AuthShell>
  )
}
