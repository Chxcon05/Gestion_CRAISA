# Guia de mantenimiento

Lo necesario para que otra persona continue el desarrollo. Antes de empezar, conviene leer el [README](../README.md) y la [documentacion tecnica](documentacion-tecnica.md).

## Antes de entregar cualquier cambio

```bash
npm run lint        # oxlint, sin errores
npm run test:todo   # typecheck + pruebas de reglas y API + pruebas en navegador
npm run build       # compilacion de la web
```

Los tres deben pasar. Las pruebas usan la base `craisa_test`; nunca tocan la de desarrollo ni la de produccion.

## Donde vive cada cosa

| Quiero cambiar... | Archivo |
|---|---|
| Aviso por WhatsApp al asignar | `apps/api/src/notifications/whatsapp.ts` |
| Captura automatica de cada canal | `apps/api/src/ingest/` (`email.ts`, `meta.ts`, `routes.ts` para el sitio web, `whatsapp.ts`; lo comun en `service.ts`) |
| Colores de cada estado | `apps/web/src/components/status.tsx` (pantalla) y `apps/api/src/leads/xlsx.ts` (Excel) |
| Colores de marca y modo oscuro | `apps/web/src/index.css` |
| Columnas de la exportacion | `apps/api/src/leads/xlsx.ts` (Excel) y `apps/api/src/leads/csv.ts` (CSV) |
| Datos de demostracion | `apps/api/prisma/seed.ts` |
| Duracion del enlace de contrasena | `apps/api/src/auth/reset.ts` |
| Estados, canales, departamentos, roles y sus etiquetas | `packages/shared/src/enums.ts` y `apps/api/prisma/schema.prisma` |
| Filtros del listado y de la exportacion | `apps/api/src/leads/query.ts` |
| Indicadores del inicio | `apps/api/src/dashboard/service.ts` y `apps/web/src/features/dashboard/` |
| Pantallas | `apps/web/src/features/` (una carpeta por modulo) |
| Puntaje de prioridad | `packages/shared/src/priority.ts` |
| Quien ve o edita que | `apps/api/src/leads/permissions.ts` |
| Reglas de validacion del formulario y del API | `packages/shared/src/schemas.ts` |
| Variables de entorno | `apps/api/src/env.ts` y `.env.example` |

## Tareas frecuentes

### Agregar o quitar lineas de negocio y productos

No requiere programar: se hace desde **Productos**, con un usuario Administrador.

### Agregar un canal de origen

1. Agregar el valor, en orden alfabetico, al `enum Channel` de `apps/api/prisma/schema.prisma`.
2. Ejecutar `npm run db:migrate`, ponerle un nombre a la migracion (por ejemplo `canal-tiktok`) y confirmar.
3. Agregar el valor a `CHANNELS` y su etiqueta a `CHANNEL_LABELS` en `packages/shared/src/enums.ts`.
4. Darle puntos en `CHANNEL_POINTS` (`packages/shared/src/priority.ts`) y un icono en `CHANNEL_ICONS` (`apps/web/src/components/channel.tsx`).
5. Ejecutar `npm run typecheck`: TypeScript senala cualquier otro lugar que falte actualizar.

### Agregar un estado

Los mismos pasos, con `LeadStatus` y `LEAD_STATUSES` en el orden del embudo. `npm run typecheck` obliga a completar `STATUS_LABELS`, `STAGE_POINTS` (`priority.ts`), `STATUS_STYLES` (`status.tsx`) y `STATUS_TONES` (`xlsx.ts`). Lo que **no** avisa y hay que revisar a mano:

- `CLOSED_STATUSES` y `NO_ACTION_STATUSES` en `enums.ts`, si el estado cierra el lead o no lleva proxima accion;
- `STARTS_NEW_LEAD` en `apps/api/src/ingest/service.ts`: si un mensaje nuevo del cliente abre otro lead;
- `CONTACTED` en `apps/api/src/dashboard/service.ts`: si cuenta como cliente contactado;
- `EXITS` en `LeadDetailPage.tsx`, si es una salida y no una etapa;
- `CLOSED_COLORS` en `DashboardPage.tsx`.

### Agregar un campo al lead

1. Agregar el campo al `model Lead` en `apps/api/prisma/schema.prisma` y ejecutar `npm run db:migrate`.
2. Agregarlo a `leadBaseSchema` en `packages/shared/src/schemas.ts` (validacion) y a `LeadListItem` o `LeadDetail` en `types.ts`.
3. Serializarlo en `apps/api/src/leads/serialize.ts`.
4. Mostrarlo en `LeadForm.tsx` y en `LeadDetailPage.tsx`; si debe exportarse, agregarlo a `xlsx.ts` y `csv.ts`.
5. Decidir que pasa con el al fusionar dos leads (`apps/api/src/leads/merge.ts`).
6. Agregar o ajustar pruebas en `apps/api/test/leads.test.ts`.

### Usuarios y contrasenas

Desde **Usuarios**: aprobar solicitudes, crear cuentas y generar el enlace para restablecer una contrasena. El enlace vence en 24 horas, sirve una vez y cierra las sesiones abiertas. `PATCH /api/users/:id` con `password` tambien la cambia, pero obliga a que el administrador la conozca.

Si nadie puede entrar como administrador, `npm run db:admin -w @craisa/api` crea uno con `ADMIN_EMAIL`, `ADMIN_NAME` y `ADMIN_PASSWORD`. No modifica usuarios existentes: hay que usar un correo que no este registrado.

### Reactivar el aviso por WhatsApp al asignar

Esta pausado desde el 08/12/2026 a pedido de Mercadeo. Para reactivarlo:

1. Poner `ASSIGNMENT_NOTICES_ENABLED = true` en `apps/api/src/notifications/whatsapp.ts`.
2. Quitar el `skip` de sus pruebas en `apps/api/test/whatsapp.test.ts`.
3. Verificar que el servidor tenga `EVOLUTION_API_KEY`, `EVOLUTION_URL` y `APP_URL`.
4. Quitar la nota de pausa del README, del manual y de la documentacion tecnica.

### Cambios en la base de datos

- **Desarrollo:** `npm run db:migrate`. Crea la migracion en `apps/api/prisma/migrations/`; hay que versionarla junto con el codigo.
- **Produccion:** `npm run db:deploy -w @craisa/api`. Solo aplica las migraciones existentes. En Railway corre en cada arranque.
- **`npm run db:reset` y `npm run db:seed` borran todos los datos.** Usarlos solo en desarrollo.

### Base de datos en Docker

- **Levantar:** `docker compose up -d db`. El servicio tiene `restart: unless-stopped`: al abrir Docker Desktop arranca solo, salvo que se haya detenido a mano.
- **Ver el estado:** `docker compose ps -a db`.
- **Apagar:** `docker compose stop db`. Los datos quedan en el volumen `craisa-pg`; `docker compose down -v` los **borra**.
- **Base de pruebas:** Prisma crea `craisa_test` la primera vez que se corren las pruebas.

## Problemas conocidos y solucion

| Sintoma | Causa y solucion |
|---|---|
| `Can't reach database server at localhost:5432` | PostgreSQL esta apagado. Con Docker: abrir Docker Desktop y ejecutar `docker compose up -d db`. El API arranca igual, pero todo lo que use la base falla. |
| El API no arranca: "Variables de entorno invalidas" | El mensaje dice cual. Lo comun es que falte `.env` o que `JWT_SECRET` tenga menos de 16 caracteres (32 en produccion). Copiar `.env.example`. |
| El login dice "Correo o contrasena incorrectos" con los usuarios demo | Los usuarios demo terminan en `@craisa.test`. Si la base esta vacia, ejecutar `npm run db:seed`. |
| El login dice "Su cuenta espera la aprobacion de un administrador" | Es una solicitud sin revisar: aprobarla en **Usuarios**. |
| "El enlace no es valido o ya vencio" | El enlace de contrasena ya se uso, paso de 24 horas o se genero otro despues. Generar uno nuevo. |
| Error 500 o "No hay conexion con el servidor" al ingresar | La web esta abierta pero el API (puerto 8081) no. Ejecutar `npm run dev`, que levanta los dos, o `npm run dev -w @craisa/api` si la web ya esta corriendo. |
| `npm start` responde el API pero no la web | Falta compilarla: `npm run build`. |
| "Demasiados intentos" o "Demasiadas solicitudes" | Limites por IP, activos solo en produccion: 10 ingresos fallidos cada 15 minutos, 5 solicitudes de acceso por hora y 10 usos del enlace de contrasena cada 15 minutos. Se liberan solos o reiniciando el API. |
| Un canal no crea leads y su ruta responde 404 | Faltan sus variables de entorno en el servidor: ver [Captura automatica](documentacion-tecnica.md#captura-automatica-de-leads). |
| Vite abre en el puerto 3001 y no en el 3000 | Ya hay otro proceso usando el 3000. Ambos funcionan; cerrar el sobrante si confunde. |
| Las pruebas e2e fallan con "port already used" | Quedo abierto un servidor de pruebas en el 3101 o el 8191. Cerrar ese proceso y repetir. |
| `prisma migrate reset` se niega a ejecutarse desde un asistente de IA | Proteccion de Prisma. Ejecutarlo a mano y solo sobre bases de desarrollo. |

## Convenciones del codigo

Estan en `AGENTS.md`. En resumen:

- Textos de interfaz y comentarios en espanol sin tildes.
- Listas visibles en orden alfabetico (los estados siguen el orden del embudo, a proposito).
- Los comentarios explican por que, no que hace el codigo.
- No se hace commit ni push sin aprobacion.
