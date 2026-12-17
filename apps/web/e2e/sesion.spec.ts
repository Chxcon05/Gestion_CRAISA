import { expect, test, type Page } from '@playwright/test'

async function login(page: Page) {
  await page.getByLabel('Correo').fill('admin@craisa.test')
  await page.getByLabel('Contraseña').fill('Craisa2026!')
  await page.getByRole('button', { name: 'Ingresar' }).click()
}

test('avisa, deja continuar y cierra la sesion por inactividad', async ({ page }) => {
  await page.clock.install()
  await page.goto('/login')
  await login(page)
  await expect(page).toHaveURL(/\/$/)
  await page.goto('/leads?status=NUEVO')
  await expect(page.getByText(/ de \d+ leads/)).toBeVisible()

  const warning = page.getByRole('dialog', { name: '¿Sigue ahi?' })
  await page.clock.fastForward('29:10')
  await expect(warning).toContainText(/se cerrara en \d+ segundos/)
  await warning.getByRole('button', { name: 'Seguir conectado' }).click()
  await expect(warning).toBeHidden()

  await page.clock.fastForward('29:10')
  await expect(warning).toBeVisible()
  await page.clock.fastForward('01:00')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText('La sesion se cerro por inactividad')).toBeVisible()
  await expect.poll(async () => (await page.request.get('/api/auth/me')).status()).toBe(401)

  // Al volver a ingresar se regresa a la misma pagina, con sus filtros.
  await login(page)
  await expect(page).toHaveURL(/\/leads\?status=NUEVO$/)
  await expect(warning).toBeHidden()
})

test('la actividad en una pestana mantiene abiertas las demas', async ({ page, context }) => {
  await context.clock.install()
  await page.goto('/login')
  await login(page)
  await expect(page).toHaveURL(/\/$/)
  const other = await context.newPage()
  await other.goto('/leads')
  await expect(other.getByText(/ de \d+ leads/)).toBeVisible()

  await context.clock.fastForward('20:00')
  await other.keyboard.press('Shift')
  await context.clock.fastForward('20:00')
  await expect(page.getByRole('button', { name: /^Notificaciones/ })).toBeVisible()
  await expect(page.getByRole('dialog', { name: '¿Sigue ahi?' })).toBeHidden()
  await expect(page).toHaveURL(/\/$/)
})

test('cerrar sesion a mano no dice que fue por inactividad', async ({ page }) => {
  await page.goto('/login')
  await login(page)
  await page.getByRole('button', { name: 'Cuenta de usuario' }).click()
  await page.getByRole('menuitem', { name: 'Cerrar sesion' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText('La sesion se cerro por inactividad')).toHaveCount(0)
})
