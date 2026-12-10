import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router'
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff, Lock } from 'lucide-react'
import { passwordResetSchema } from '@craisa/shared'
import { z } from 'zod'
import { api } from '@/lib/api'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { AuthShell, inputClass } from './AuthShell'

const formSchema = z
  .object({ confirm: z.string(), password: passwordResetSchema.shape.password })
  .refine((v) => v.confirm === v.password, { message: 'Las contraseñas no coinciden', path: ['confirm'] })
type Values = z.input<typeof formSchema>

const NO_LINK = 'El enlace no es valido o ya vencio. Pida uno nuevo al administrador'

export function ResetPasswordPage() {
  // El token llega en el fragmento (#) para que no viaje al servidor ni quede en el Referer.
  const [token] = useState(() => window.location.hash.slice(1))
  const [done, setDone] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(formSchema) })

  // Se quita de la barra de direcciones: ya esta en memoria y asi no queda en el historial ni en una captura.
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname)
  }, [])

  const onSubmit = handleSubmit(async ({ password }) => {
    try {
      await api('/auth/reset', { method: 'POST', json: { password, token } })
      setDone(true)
    } catch (e) {
      setError('root', { message: e instanceof Error ? e.message : 'No se pudo guardar la contraseña' })
    }
  })

  if (done) {
    return (
      <AuthShell>
        <CheckCircle2 className="size-10 text-emerald-600" />
        <h1 className="mt-4 text-[2rem] leading-tight font-semibold tracking-tight text-stone-900">Contraseña actualizada</h1>
        <p className="mt-2 text-sm text-stone-500">Ya puede ingresar con su contraseña nueva.</p>
        <Button asChild size="lg" className="mt-8 w-full">
          <Link to="/login">
            Iniciar sesion
            <ArrowRight />
          </Link>
        </Button>
      </AuthShell>
    )
  }

  const errorBox = (message: string) => (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <span>{message}</span>
    </div>
  )

  return (
    <AuthShell>
      <p className="text-sm font-medium text-brand-700">Gestion de leads comerciales</p>
      <h1 className="mt-2 text-[2rem] leading-tight font-semibold tracking-tight text-stone-900">Nueva contraseña</h1>
      <p className="mt-2 text-sm text-stone-500">Elija la contraseña con la que va a ingresar de ahora en adelante.</p>

      {token ? (
        <form onSubmit={onSubmit} noValidate className="mt-8 space-y-5">
          <div className="space-y-1.5">
            <label htmlFor="new-password" className="block text-[13px] font-medium text-stone-700">
              Contraseña nueva
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-stone-400" />
              <input
                id="new-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                className={cn(inputClass, 'pr-11')}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'new-password-error' : 'new-password-hint'}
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
            {errors.password ? (
              <p id="new-password-error" className="text-xs font-medium text-red-600">
                {errors.password.message}
              </p>
            ) : (
              <p id="new-password-hint" className="text-xs text-stone-500">
                Minimo 8 caracteres, con letras y numeros.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="confirm-password" className="block text-[13px] font-medium text-stone-700">
              Repita la contraseña
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-stone-400" />
              <input
                id="confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                className={inputClass}
                aria-invalid={Boolean(errors.confirm)}
                aria-describedby={errors.confirm ? 'confirm-password-error' : undefined}
                {...register('confirm')}
              />
            </div>
            {errors.confirm && (
              <p id="confirm-password-error" className="text-xs font-medium text-red-600">
                {errors.confirm.message}
              </p>
            )}
          </div>

          {errors.root?.message && errorBox(errors.root.message)}

          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Guardando...' : 'Guardar contraseña'}
            {isSubmitting ? null : <ArrowRight />}
          </Button>
        </form>
      ) : (
        <div className="mt-8">{errorBox(NO_LINK)}</div>
      )}

      <p className="mt-6 text-center text-sm text-stone-500">
        <Link to="/login" className="font-medium text-brand-700 hover:underline">
          Volver a iniciar sesion
        </Link>
      </p>
    </AuthShell>
  )
}
