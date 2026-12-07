import { useState } from 'react'
import { Moon, Sun } from 'lucide-react'

// La clave la lee tambien el script en linea de index.html, que pone la clase antes de pintar para que
// la pagina no destelle en claro al recargar.
const STORAGE_KEY = 'tema'

export function ThemeToggle({ className }: { className?: string }) {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const label = dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'

  const toggle = () => {
    const next = !dark
    document.documentElement.classList.toggle('dark', next)
    try {
      localStorage.setItem(STORAGE_KEY, next ? 'oscuro' : 'claro')
    } catch {
      // Sin almacenamiento (modo privado estricto) el cambio dura hasta recargar.
    }
    setDark(next)
  }

  return (
    <button type="button" onClick={toggle} aria-label={label} title={label} className={className}>
      {dark ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
    </button>
  )
}
