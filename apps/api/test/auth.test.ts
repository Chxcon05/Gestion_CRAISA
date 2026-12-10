import { beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { app, login, resetDb, PASSWORD } from './helpers.ts'
import { prisma } from '../src/lib/prisma.ts'

describe('auth', () => {
  beforeAll(resetDb)

  it('rechaza credenciales incorrectas sin revelar si el correo existe', async () => {
    const a = await request(app).post('/api/auth/login').send({ email: 'ana@t.cr', password: 'mala' })
    const b = await request(app).post('/api/auth/login').send({ email: 'nadie@t.cr', password: 'mala' })
    expect(a.status).toBe(401)
    expect(b.status).toBe(401)
    expect(a.body.error.message).toBe(b.body.error.message)
  })

  it('emite cookie httpOnly y responde /me', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'ana@t.cr', password: PASSWORD })
    expect(res.status).toBe(200)
    const cookie = String(res.headers['set-cookie'])
    expect(cookie).toMatch(/craisa_session=/)
    expect(cookie).toMatch(/HttpOnly/i)
    const agent = await login('ana@t.cr')
    const me = await agent.get('/api/auth/me')
    expect(me.body).toMatchObject({ email: 'ana@t.cr', role: 'VENDEDOR' })
  })

  it('bloquea el API sin sesion', async () => {
    expect((await request(app).get('/api/leads')).status).toBe(401)
  })

  it('un usuario desactivado pierde el acceso de inmediato', async () => {
    const agent = await login('beto@t.cr')
    await prisma.user.update({ where: { email: 'beto@t.cr' }, data: { active: false } })
    expect((await agent.get('/api/leads')).status).toBe(401)
  })

  it('solo ADMIN gestiona usuarios', async () => {
    const vendedor = await login('ana@t.cr')
    expect((await vendedor.get('/api/users')).status).toBe(403)
    const admin = await login('admin@t.cr')
    expect((await admin.get('/api/users')).status).toBe(200)
  })

  describe('registro con aprobacion', () => {
    const solicitud = { name: 'Laura Vega', email: 'laura.vega@craisa.com', password: 'Ventas2026', department: 'MOVIMIENTO_CARGA', whatsapp: '+506 8888-7777' }

    it('crea la cuenta pendiente, desactivada y como Vendedor, sin abrir sesion', async () => {
      const res = await request(app).post('/api/auth/register').send({ ...solicitud, role: 'ADMIN' })
      expect(res.status).toBe(201)
      expect(String(res.headers['set-cookie'] ?? '')).not.toMatch(/craisa_session=/)
      const user = await prisma.user.findUniqueOrThrow({ where: { email: solicitud.email } })
      expect(user).toMatchObject({
        active: false,
        department: 'MOVIMIENTO_CARGA',
        pending: true,
        role: 'VENDEDOR',
        whatsapp: '50688887777',
      })
    })

    it('rechaza otro dominio, el telefono vacio o sin formato y un correo repetido', async () => {
      const ajeno = await request(app).post('/api/auth/register').send({ ...solicitud, email: 'laura@gmail.com' })
      expect(ajeno.status).toBe(400)
      const sinTelefono = await request(app).post('/api/auth/register').send({ ...solicitud, whatsapp: '' })
      expect(sinTelefono.status).toBe(400)
      const sinFormato = await request(app).post('/api/auth/register').send({ ...solicitud, whatsapp: '88887777' })
      expect(sinFormato.status).toBe(400)
      expect((await request(app).post('/api/auth/register').send(solicitud)).status).toBe(409)
    })

    it('solo con la clave correcta avisa que la cuenta espera aprobacion', async () => {
      const mala = await request(app).post('/api/auth/login').send({ email: solicitud.email, password: 'Otra2026' })
      expect(mala.status).toBe(401)
      const buena = await request(app).post('/api/auth/login').send({ email: solicitud.email, password: solicitud.password })
      expect(buena.status).toBe(403)
      expect(buena.body.error.code).toBe('PENDING_APPROVAL')
    })

    it('un vendedor no puede aprobar, el admin si y entonces entra', async () => {
      const { id } = await prisma.user.findUniqueOrThrow({ where: { email: solicitud.email } })
      const vendedor = await login('ana@t.cr')
      expect((await vendedor.patch(`/api/users/${id}`).send({ active: true })).status).toBe(403)

      const admin = await login('admin@t.cr')
      const res = await admin.patch(`/api/users/${id}`).send({ active: true })
      expect(res.body).toMatchObject({ active: true, pending: false })
      const entra = await request(app).post('/api/auth/login').send({ email: solicitud.email, password: solicitud.password })
      expect(entra.status).toBe(200)
      // El menu de la cuenta muestra el departamento junto al nombre.
      expect(entra.body.department).toBe('MOVIMIENTO_CARGA')
      // Y la lista para asignar leads lo pone junto al nombre.
      const { users } = (await admin.get('/api/catalogs')).body as { users: { department: string | null; id: string }[] }
      expect(users.find((u) => u.id === id)?.department).toBe('MOVIMIENTO_CARGA')
      expect(await prisma.auditLog.count({ where: { action: 'USUARIO_APROBADO' } })).toBe(1)
    })
  })

  // Al final del archivo: cambia la clave de Ana y el helper login() ya no serviria para ella.
  describe('restablecer contraseña con enlace del admin', () => {
    const NUEVA = 'NuevaClave2026'
    const pedirEnlace = async (email: string) => {
      const { id } = await prisma.user.findUniqueOrThrow({ where: { email } })
      const admin = await login('admin@t.cr')
      return admin.post(`/api/users/${id}/reset-link`)
    }
    const restablecer = (token: string, password = NUEVA) =>
      request(app).post('/api/auth/reset').send({ password, token })

    it('solo el admin genera el enlace, y en la BD queda el hash, no el token', async () => {
      const { id } = await prisma.user.findUniqueOrThrow({ where: { email: 'ana@t.cr' } })
      const vendedor = await login('ana@t.cr')
      expect((await vendedor.post(`/api/users/${id}/reset-link`)).status).toBe(403)

      const res = await pedirEnlace('ana@t.cr')
      expect(res.status).toBe(201)
      expect(res.body.token).toMatch(/^[\w-]{40,}$/)
      const user = await prisma.user.findUniqueOrThrow({ where: { id } })
      expect(user.resetTokenHash).toBeTruthy()
      expect(user.resetTokenHash).not.toBe(res.body.token)
      expect(user.resetTokenExpiresAt!.getTime()).toBeGreaterThan(Date.now() + 23 * 3600_000)
    })

    it('rechaza un enlace inventado, uno anulado por otro nuevo y uno vencido', async () => {
      expect((await restablecer('x'.repeat(43))).body.error.code).toBe('INVALID_RESET_LINK')

      const viejo = (await pedirEnlace('ana@t.cr')).body.token
      const nuevo = (await pedirEnlace('ana@t.cr')).body.token
      expect((await restablecer(viejo)).status).toBe(400)

      await prisma.user.update({ where: { email: 'ana@t.cr' }, data: { resetTokenExpiresAt: new Date(Date.now() - 1000) } })
      expect((await restablecer(nuevo)).status).toBe(400)
    })

    it('cambia la clave una sola vez y cierra las sesiones abiertas', async () => {
      const sesionVieja = await login('ana@t.cr')
      const token = (await pedirEnlace('ana@t.cr')).body.token
      expect((await restablecer(token)).status).toBe(204)
      expect((await restablecer(token, 'OtraClave2026')).status).toBe(400)

      expect((await sesionVieja.get('/api/auth/me')).status).toBe(401)
      const conVieja = await request(app).post('/api/auth/login').send({ email: 'ana@t.cr', password: PASSWORD })
      expect(conVieja.status).toBe(401)
      const conNueva = await request(app).post('/api/auth/login').send({ email: 'ana@t.cr', password: NUEVA })
      expect(conNueva.status).toBe(200)
      expect(await prisma.auditLog.count({ where: { action: 'CONTRASENA_RESTABLECIDA' } })).toBe(1)
    })

    it('no genera enlace para una solicitud pendiente ni para una cuenta desactivada', async () => {
      await prisma.user.create({
        data: { active: false, email: 'pendiente@craisa.com', name: 'Pendiente', passwordHash: 'x', pending: true },
      })
      expect((await pedirEnlace('pendiente@craisa.com')).body.error.code).toBe('USER_PENDING')
      expect((await pedirEnlace('beto@t.cr')).body.error.code).toBe('USER_INACTIVE')
    })
  })
})
