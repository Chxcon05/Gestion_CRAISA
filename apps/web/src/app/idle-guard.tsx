import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router'
import { SESSION_WARNING_SECONDS } from '@craisa/shared'
import { IDLE_MS, endSession, idleMs, isIdle, markActivity, renewSession } from '@/lib/activity'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useLogout } from './auth'

const WARN_AT_MS = IDLE_MS - SESSION_WARNING_SECONDS * 1000

// Sin 'scroll': tambien salta cuando la pagina se acomoda sola al recargar datos.
const EVENTS = ['keydown', 'pointerdown', 'pointermove', 'touchstart', 'wheel'] as const

export function IdleGuard() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  const logout = useLogout()
  const [secondsLeft, setSecondsLeft] = useState<number>()

  const close = () => {
    // Se sale de la pantalla antes de avisar al API: sin red, los datos quedarian a la vista mientras responde.
    qc.clear()
    void navigate('/login', { replace: true, state: { from: location.pathname + location.search, idle: true } })
    void endSession()
  }
  const closeRef = useRef(close)
  useEffect(() => {
    closeRef.current = close
  })

  useEffect(() => {
    let closed = false
    const check = () => {
      if (closed) return
      const idle = idleMs()
      if (idle >= IDLE_MS) {
        closed = true
        closeRef.current()
      } else {
        setSecondsLeft(idle >= WARN_AT_MS ? Math.ceil((IDLE_MS - idle) / 1000) : undefined)
      }
    }

    let x = -1
    let y = -1
    const onActivity = (e: Event) => {
      // Chrome repite pointermove sin que el mouse se mueva cuando cambia lo que hay debajo.
      if (e instanceof PointerEvent && e.type === 'pointermove') {
        if (e.screenX === x && e.screenY === y) return
        x = e.screenX
        y = e.screenY
      }
      const idle = idleMs()
      // Con el aviso a la vista, o al despertar el equipo, ya no basta con rozar el mouse: hay que responderlo.
      if (idle >= WARN_AT_MS) return
      if (idle >= 1000) markActivity()
      renewSession()
    }

    // Abrir o recargar la pagina cuenta como actividad, salvo que ya hubiera vencido.
    if (!isIdle()) {
      markActivity()
      renewSession()
    }
    check()
    const timer = setInterval(check, 1000)
    document.addEventListener('visibilitychange', check)
    for (const name of EVENTS) window.addEventListener(name, onActivity, { capture: true, passive: true })
    return () => {
      closed = true
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
      for (const name of EVENTS) window.removeEventListener(name, onActivity, { capture: true })
    }
  }, [])

  const stay = () => {
    markActivity()
    renewSession(true)
    setSecondsLeft(undefined)
  }

  return (
    <Dialog
      open={secondsLeft !== undefined}
      onOpenChange={(open) => !open && stay()}
      title="¿Sigue ahi?"
      className="max-w-md"
      footer={
        <>
          <Button variant="secondary" onClick={logout}>
            Cerrar sesion
          </Button>
          <Button onClick={stay}>Seguir conectado</Button>
        </>
      }
    >
      <p className="text-sm text-stone-600">
        Por seguridad, la sesion se cerrara en{' '}
        <strong className="tabular-nums">
          {secondsLeft} {secondsLeft === 1 ? 'segundo' : 'segundos'}
        </strong>
        .
      </p>
    </Dialog>
  )
}
