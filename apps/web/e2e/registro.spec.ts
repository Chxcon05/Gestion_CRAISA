import { expect, test, type Page } from '@playwright/test'

const ADMIN_PASSWORD = 'Craisa2026!'
const PASSWORD = 'Ventas2026'

async function fillLogin(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('Correo').fill(email)
  await page.getByLabel('Contraseña').fill(password)
  await page.getByRole('button', { name: 'Ingresar' }).click()
}

test('un vendedor solicita acceso, el admin lo aprueba y entonces ingresa', async ({ page }) => {
  const email = 'laura.vega@craisa.com'

  await page.goto('/login')
  await page.getByRole('link', { name: 'Solicitar acceso' }).click()
  await page.getByLabel('Correo corporativo').fill('laura@gmail.com')
  await page.getByRole('button', { name: 'Enviar solicitud' }).click()
  await expect(page.getByText('Use su correo @craisa.com')).toBeVisible()

  await page.getByLabel('Nombre completo').fill('Laura Vega')
  await page.getByLabel('Correo corporativo').fill(email)
  await page.getByLabel('Contraseña').fill(PASSWORD)
  await page.getByRole('button', { name: 'Enviar solicitud' }).click()
  await expect(page.getByText('Elija su departamento')).toBeVisible()
  await expect(page.getByText('Ingrese su telefono empresarial')).toBeVisible()

  await page.getByLabel('Departamento').selectOption('CONSTRUCCION')

  await page.getByLabel('WhatsApp empresarial').pressSequentially('888877')
  await page.getByRole('button', { name: 'Enviar solicitud' }).click()
  await expect(page.getByText('Use el formato +506 8888-7777')).toBeVisible()
  await page.getByLabel('WhatsApp empresarial').pressSequentially('77')
  await expect(page.getByLabel('WhatsApp empresarial')).toHaveValue('+506 8888-7777')
  await page.getByRole('button', { name: 'Enviar solicitud' }).click()
  await expect(page.getByRole('heading', { name: 'Solicitud enviada' })).toBeVisible()

  await fillLogin(page, email, PASSWORD)
  await expect(page.getByRole('alert')).toContainText('espera la aprobacion')

  await fillLogin(page, 'admin@craisa.test', ADMIN_PASSWORD)
  await expect(page.getByRole('heading', { name: /^Buen(os|as) (dias|tardes|noches)/ })).toBeVisible()
  await page.goto('/admin/usuarios')
  const row = page.getByRole('row').filter({ hasText: email })
  await expect(row.getByText('Solicitud pendiente')).toBeVisible()
  await expect(row.getByLabel('Departamento de Laura Vega')).toHaveValue('CONSTRUCCION')
  await expect(row.getByText('Laura Vega (Construccion)')).toBeVisible()
  await row.getByRole('button', { name: 'Aprobar' }).click()
  await expect(row.getByText('Solicitud pendiente')).toBeHidden()

  const whatsapp = row.getByLabel('WhatsApp de Laura Vega')
  await expect(row.getByText('+506', { exact: true })).toBeVisible()
  await expect(whatsapp).toHaveValue('8888-7777')
  await whatsapp.fill('877766')
  await expect(whatsapp).toHaveValue('8777-66')
  await whatsapp.press('Enter')
  await expect(row.getByText('Ingrese los 8 digitos del numero')).toBeVisible()
  await expect(whatsapp).toHaveAttribute('aria-invalid', 'true')
  await whatsapp.fill('87776666')
  await whatsapp.press('Enter')
  // El aviso de Aprobar puede seguir en pantalla: se mira el ultimo, y el valor de abajo confirma el guardado.
  await expect(page.getByText('Usuario actualizado').last()).toBeVisible()
  await expect(whatsapp).toHaveValue('8777-6666')

  await page.context().clearCookies()
  await fillLogin(page, email, PASSWORD)
  await expect(page.getByRole('heading', { name: /^Buen(os|as) (dias|tardes|noches)/ })).toBeVisible()
})

test('el admin genera un enlace y el vendedor elige su contraseña nueva', async ({ page }) => {
  const email = 'mario.solis@craisa.com'
  await fillLogin(page, 'admin@craisa.test', ADMIN_PASSWORD)
  await expect(page.getByRole('heading', { name: /^Buen(os|as) (dias|tardes|noches)/ })).toBeVisible()
  // Usuario propio de esta prueba: cambiar la clave de uno del seed romperia las otras pruebas.
  const created = await page.request.post('/api/users', {
    data: { email, name: 'Mario Solis', password: 'Inicial2026', role: 'VENDEDOR' },
  })
  expect(created.status()).toBe(201)

  await page.goto('/admin/usuarios')
  await page.getByRole('button', { name: 'Restablecer contraseña de Mario Solis' }).click()
  const link = await page.getByRole('textbox', { name: 'Enlace para restablecer' }).inputValue()
  expect(link).toMatch(/\/restablecer#[\w-]{40,}$/)

  await page.context().clearCookies()
  await page.goto(link)
  await page.getByLabel('Contraseña nueva').fill('Elegida2026')
  await page.getByLabel('Repita la contraseña').fill('Otra2026')
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(page.getByText('Las contraseñas no coinciden')).toBeVisible()
  await page.getByLabel('Repita la contraseña').fill('Elegida2026')
  await page.getByRole('button', { name: 'Guardar contraseña' }).click()
  await expect(page.getByRole('heading', { name: 'Contraseña actualizada' })).toBeVisible()

  await fillLogin(page, email, 'Elegida2026')
  await expect(page.getByRole('heading', { name: /^Buen(os|as) (dias|tardes|noches)/ })).toBeVisible()
})
