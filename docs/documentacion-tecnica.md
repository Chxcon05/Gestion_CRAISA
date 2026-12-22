# Documentacion tecnica

## Arquitectura

```
Correo (IMAP), Evolution (WhatsApp), Meta, sitio web
                          |
                          v
apps/web (React + Vite)  --/api-->  apps/api (Express 5)  --Prisma-->  PostgreSQL
                \                        /
                 packages/shared (Zod, enums, tipos)
```

- **Desarrollo:** Vite sirve la web en el puerto 3000 y redirige `/api` al API en el 8081. Al ser el mismo origen, la cookie de sesion funciona sin configurar CORS.
- **Produccion:** `npm run build` y luego `npm start`. El proceso del API sirve tambien `apps/web/dist`.
- **`packages/shared`** contiene los esquemas de validacion, los enums y sus etiquetas, y el calculo de la prioridad. El formulario y el servidor validan con el mismo codigo, asi que los mensajes coinciden.
- **Al arrancar**, el API calcula la prioridad de los leads que no la tengan y, si el correo esta configurado, empieza a revisar el buzon.

## Revision de tecnologias

El prototipo anterior era React 18 + Express 4 + Prisma 5 en JavaScript, con todo el API en un `server.js` de unas 300 lineas. Tenia estos problemas:

- estilos en linea por todas partes;
- contrasenas con SHA-256 sin sal;
- inicio de sesion automatico con credenciales fijas en el front;
- una exportacion CSV que devolvia siempre la misma fila.

La base (React + Express + PostgreSQL) es adecuada para una herramienta interna de registro y consulta, asi que se mantuvo y se completo:

| Decision | Motivo |
|---|---|
| TypeScript estricto | Detecta en compilacion errores que antes llegaban a ejecucion, como los campos inexistentes del antiguo GET /api/leads/:code. |
| Zod compartido | Una sola definicion de reglas para el formulario y el API. |
| Prisma 6 + enums nativos de PostgreSQL | La base de datos tambien rechaza estados o canales invalidos. Las migraciones quedan versionadas. |
| Express 5 modular | Captura los errores asincronos de forma nativa. Cada modulo tiene rutas y servicio separados. |
| Cookie httpOnly + bcrypt | El token no es accesible desde JavaScript y las contrasenas quedan con sal y costo. |
| Tailwind 4 + componentes sobre Radix | Interfaz consistente y accesible: foco, teclado y lectores de pantalla en dialogos, menus y popovers. |
| TanStack Query | Cache, estados de carga y error, y refresco del listado y del dashboard tras cada cambio. |
| Recharts, cargado solo en el dashboard | Cada pantalla se descarga al visitarla; el login y el listado no cargan graficos. |
| ExcelJS | El Excel sale con formato, filtros y fechas reales, que un CSV no puede llevar. |
| Vitest + Supertest + Playwright | Pruebas de reglas, de API contra una base real y de flujos en el navegador. |

Se descarto Next.js porque no hay paginas publicas, SEO ni renderizado en servidor que lo justifiquen. Usar un CRM comercial es una decision de CRAISA (ver Alcance en el README).

## Estructura

```
apps/api/
  prisma/          schema.prisma, migrations/, seed.ts, crear-admin.ts
  src/
    app.ts         middleware y montaje de rutas
    server.ts      arranque y servido de la web compilada
    env.ts         variables de entorno validadas
    audit/         consulta del registro de auditoria
    auth/          login, logout, me, registro, restablecer contrasena, requireAuth, requireRole
    catalogs/      lineas y productos
    dashboard/     agregados por estado, canal, linea y periodo, y tiempo de respuesta
    ingest/        captura automatica: correo, Meta, sitio web y WhatsApp
    leads/         rutas, servicio, permisos, filtros, CSV, Excel, tablero y calendario, duplicados, prioridad, fusion
    lib/           errores HTTP, prisma, auditoria, fechas, envio por Evolution
    notifications/ avisos de la campana, acciones vencidas y aviso por WhatsApp (pausado)
    users/         gestion de usuarios y primer administrador
  test/            pruebas de API y servidor para e2e
apps/web/src/
  app/             router, layout, busqueda rapida (Ctrl+K), sesion y guardas por rol
  components/      UI base y componentes comunes, modo oscuro
  features/        admin, auth, dashboard, leads, notifications
  lib/             cliente HTTP y formatos es-CR
apps/web/public/   logo, favicon y tema.js (aplica el modo oscuro antes de pintar)
apps/web/e2e/      pruebas Playwright
packages/shared/   enums, esquemas, prioridad y tipos de respuesta
docker-compose.yml PostgreSQL (db) y, con el perfil whatsapp, Evolution API
railway.json       compilacion y arranque en Railway
```

## API

Todas las rutas usan el prefijo `/api`. Requieren sesion salvo las de `/auth` marcadas como publicas, `/health` y `/ingest`, que se autentica por canal. Los errores tienen la forma `{ error: { code, message, fields } }`.

### Acceso

| Metodo y ruta | Roles | Descripcion |
|---|---|---|
| GET /health | Publico | Responde `{ ok: true }`. No consulta la base. |
| GET /auth/me | Todos | Usuario actual. |
| POST /auth/login | Publico | Inicia sesion (cookie craisa_session, vence por inactividad y a las 8 h). Una solicitud sin aprobar responde 403 `PENDING_APPROVAL`, solo con la contrasena correcta. |
| POST /auth/logout | Publico | Cierra la sesion. |
| POST /auth/register | Publico | Solicitud de acceso: nombre, correo `@craisa.com`, departamento, WhatsApp y contrasena. Crea un Vendedor pendiente y sin acceso. |
| POST /auth/renew | Todos | Alarga la sesion mientras la persona usa el sistema, sin pasar de 8 h desde el ingreso. |
| POST /auth/reset | Publico | Cambia la contrasena con `{ token, password }` de un enlace vigente. No abre sesion. |

### Leads

| Metodo y ruta | Roles | Descripcion |
|---|---|---|
| GET /leads | Todos | Listado paginado, con el conteo por estado. Filtros: q, status, channel, businessLineId, assignedToId (none = sin asignar), from, to, overdue=1, due (today, week), sort, dir, page, pageSize (5 a 100). |
| POST /leads | Todos | Registrar lead. |
| GET /leads/board | Todos | Tablero: por estado, el total y hasta 50 leads (abiertos por prioridad, cerrados por ultima actualizacion). Mismos filtros que el listado, sin status ni paginacion. |
| GET /leads/calendar | Todos | Leads abiertos con proxima accion en month=AAAA-MM; si el mes contiene hoy, tambien los vencidos. Mismos filtros que el tablero. |
| GET /leads/duplicates | Todos | Hasta 5 leads con el mismo email o phone (ultimos 8 digitos); exclude omite un codigo. Busca en todos los leads y `canOpen` dice si el usuario puede abrir cada uno. |
| GET /leads/export.csv | Todos | Mismas filas que el Excel en CSV (separador ;), para integraciones. |
| GET /leads/export.xlsx | Todos | Excel con formato: mismos filtros que el listado, sin paginar (maximo 10 000 filas). Lo usan los botones de exportar. |
| GET /leads/:code | Todos | Detalle con bitacora y permisos (canEdit, canDelete). |
| PATCH /leads/:code | Editor del lead | Editar datos, proxima accion o responsable. No cambia el estado, salvo el paso de Nuevo a Asignado al poner el primer responsable, que exige linea y producto. |
| DELETE /leads/:code | ADMIN | Eliminar. |
| GET /leads/:code/attachments/:id | Todos | Captura de una nota. |
| POST /leads/:code/merge | ADMIN | Fusiona `{ from }` en este lead: completa sus campos vacios, le pasa bitacora, capturas y avisos, y borra el otro. |
| POST /leads/:code/next-action/complete | Editor del lead | Pasa la proxima accion a la bitacora y la borra del lead. |
| POST /leads/:code/notes | Editor del lead | Agregar nota `{ content, images }`: hasta 4 imagenes en base64 (PNG, JPG o WebP) de 1.5 MB. |
| POST /leads/:code/status | Editor del lead | Cambiar estado con nota y, si es Perdido, motivo. Acepta `businessLineId` y `productId`: para avanzar, el lead debe quedar fuera de `INGEST_BUSINESS_LINE` y con producto si la linea tiene alguno activo. Nuevo, Perdido, Cliente no respondio y No aplica no los exigen. |

"Todos" significa dentro del alcance de cada rol: ver [Permisos](#permisos).

### Lo demas

| Metodo y ruta | Roles | Descripcion |
|---|---|---|
| GET /audit | ADMIN | Registro de auditoria paginado. Filtros: action, userId, from, to (dias de Costa Rica), page, pageSize. |
| GET /catalogs | Todos | Lineas, productos y usuarios activos. |
| POST, PATCH y DELETE /catalogs/lines, /catalogs/products | ADMIN | Crear, renombrar, activar y eliminar lineas y productos. DELETE responde 409 si algun lead los usa; una linea se borra con sus productos. |
| GET /dashboard | Todos | from, to, granularity (day, week, month). Sin granularity la elige el API segun lo que abarque el periodo. |
| GET y POST /ingest/meta, POST /ingest/web, POST /ingest/whatsapp | Clave o firma del canal | Ver [Captura automatica](#captura-automatica-de-leads). |
| GET /notifications | Todos | Ultimos 20 avisos del usuario, cuantos sin leer y cuantas acciones vencidas ve. |
| POST /notifications/:id/read, /notifications/read-all | Todos | Marcar uno o todos los avisos propios como leidos. |
| GET, POST, PATCH y DELETE /users | ADMIN | Gestion de usuarios. Activar una solicitud pendiente la aprueba. Un admin no puede eliminarse, desactivarse ni quitarse el rol a si mismo. |
| POST /users/:id/reset-link | ADMIN | Genera el enlace para restablecer la contrasena y devuelve `{ token, expiresAt }` una sola vez. Anula el anterior. |

## Permisos

Hay dos roles. Mercadeo usa el rol Administrador.

| Accion | Administrador | Vendedor |
|---|---|---|
| Ver leads, dashboard y exportar | Todos | Solo asignados a el o registrados por el |
| Registrar lead | Asigna a cualquiera | Solo a si mismo |
| Editar, cambiar estado, notas | Todos | Los suyos |
| Reasignar | A cualquiera | Solo a si mismo |
| Eliminar y fusionar leads | Si | No |
| Auditoria, productos y usuarios | Si | No |

El alcance se aplica en el servidor (`apps/api/src/leads/permissions.ts`) en todas las consultas, incluidas la exportacion y el dashboard. Un lead fuera del alcance responde 404, para no confirmar que existe. La excepcion a proposito es el aviso de duplicados: muestra codigo, nombre, empresa, estado y responsable de leads ajenos, para que dos vendedores no atiendan al mismo cliente sin saberlo.

## Seguridad

- **Contrasenas:** bcrypt (costo 10), minimo 8 caracteres con letras y numeros. El login responde igual y tarda lo mismo exista o no el correo.
- **Sesion:** JWT (HS256) en cookie httpOnly, SameSite=Lax y Secure en produccion. El usuario se consulta en cada peticion, asi que desactivarlo o cambiar su rol surte efecto de inmediato. La cookie lleva `sessionVersion`: cambiar la contrasena cierra las sesiones abiertas.
- **Inactividad:** la web mide el uso real (mouse, teclado y toques), comparte la marca entre pestanas, avisa un minuto antes y cierra a los 30 minutos (`SESSION_IDLE_MINUTES` en `packages/shared/src/session.ts`). El API vence la cookie a los 32 si nadie la renueva con `POST /auth/renew`; las demas peticiones no la alargan, porque la campana consulta cada minuto aunque no haya nadie.
- **Solicitud de acceso:** solo correos `@craisa.com`. El sistema no verifica que el correo sea de quien lo escribe: lo confirma el administrador al aprobar.
- **Enlace de contrasena:** 32 bytes aleatorios, un solo uso, 24 horas. En la base queda solo el SHA-256. Va en el fragmento de la URL (`/restablecer#...`), que el navegador no manda al servidor. No se genera para cuentas pendientes ni desactivadas.
- **Limites por IP, solo en produccion:** 10 ingresos fallidos cada 15 minutos, 5 solicitudes de acceso por hora y 10 usos del enlace cada 15 minutos. El contador vive en memoria del proceso.
- **Arranque:** el API no arranca sin JWT_SECRET (minimo 16 caracteres; 32 en produccion).
- **Cabeceras:** helmet. Su CSP bloquea scripts en linea; por eso `tema.js` es un archivo aparte.
- **Tamano del cuerpo:** 100 KB en general, 1 MB en los webhooks de Meta y WhatsApp y 9 MB en las notas con capturas. Al pasarse responde 413.
- **Capturas:** el tipo se decide por los primeros bytes del archivo y no por lo que declara el navegador. Solo las ve quien ve el lead.
- **Exportacion:** el CSV neutraliza la inyeccion de formulas en celdas que empiezan con igual, mas, menos o arroba.
- **Auditoria:** ingresos, solicitudes, contrasenas, exportaciones, leads automaticos, fusiones, borrados y cambios de usuarios quedan en audit_logs.

## Prioridad de los leads

`scoreLead()` (`packages/shared/src/priority.ts`) suma puntos de 0 a 100. Alta desde 80, Media desde 60. Los leads cerrados quedan en 0 y sin nivel.

| Criterio | Puntos |
|---|---|
| Etapa | Nuevo o Asignado 10, Contactado 15, En seguimiento 25, Oportunidad comercial 35 |
| Canal | Facebook o Instagram 5, Otro 10, Correo, Sitio web o WhatsApp 15, Feria o Llamada 20, Visita comercial 25 |
| Consulta de una empresa | 15 |
| Dejo telefono y correo | 10 |
| Producto de interes definido | 10 |
| Descripcion de 80 caracteres o mas | 5 |

El puntaje se guarda en `leads.score` para ordenar, y se recalcula con cada cambio que lo afecte. Los motivos se arman al leer el lead.

## Tiempo de respuesta

Se mide desde que se crea el lead hasta su primer paso a Contactado o a un estado posterior (incluidos Ganado, Perdido y Cliente no respondio; No aplica no cuenta). Los leads registrados ya contactados quedan fuera. "Sin contactar" son los abiertos que aun no llegan ahi.

## Captura automatica de leads

Los canales digitales crean el lead sin intervencion de una persona. Cada canal tiene su ruta bajo `/api/ingest`, fuera de la sesion, y todos pasan por `ingestLead()` (`apps/api/src/ingest/service.ts`).

- **Sitio web:** `POST /api/ingest/web` con la cabecera `X-Ingest-Key` igual a `INGEST_WEB_SECRET`. Cuerpo JSON: `contactName`, `email` y/o `phone`, `company` (opcional), `businessLine` (opcional: nombre de la linea, se compara sin tildes ni mayusculas; si no coincide se usa la de por defecto), `message` y `website` (campo trampa que debe llegar vacio). Responde `201 { code }`.
- **Quien lo llama:** la funcion de servidor del sitio en Vercel, nunca el navegador, para que la clave no quede expuesta.
- **Resultado:** lead en estado Nuevo y sin responsable, con `autoCaptured = true` y en la linea `INGEST_BUSINESS_LINE` (por defecto "Sin clasificar", que se crea sola). Cuenta en "Nuevos sin atender" y todos los administradores activos reciben el aviso en la campana. Cuando un administrador le pone responsable pasa a Asignado. Cada envio crea un lead nuevo, sin deduplicacion.
- **Seguridad:** clave comparada en tiempo constante; sin `INGEST_WEB_SECRET` la ruta responde 404. Limite global de 60 solicitudes por minuto en produccion.
- **Correo:** el servidor revisa por IMAP el buzon `MAIL_IMAP_USER` (info@craisa.com, Google Workspace) cada `MAIL_POLL_SECONDS` segundos (`apps/api/src/ingest/email.ts`). No es una ruta: arranca con el servidor si estan `MAIL_IMAP_USER` y `MAIL_IMAP_PASSWORD`.
  - **Clave:** contrasena de aplicacion de Google (requiere verificacion en dos pasos en la cuenta). La clave normal no funciona por IMAP.
  - **Solo lectura:** la carpeta se abre con EXAMINE; no se marca nada como leido ni se mueve. Lo importado se reconoce por `externalRef = email:<Message-ID>`, que es unico.
  - **Ventana:** cada pasada mira los correos de las ultimas `MAIL_LOOKBACK_HOURS` horas (48 por defecto); al activarla la primera vez se importan esos correos.
  - **Filtros:** no generan lead los boletines (cabeceras List-*), las respuestas automaticas (Auto-Submitted, X-Autoreply), los remitentes no-reply o de sistema ni lo que envia el propio buzon.
  - **Lead:** canal Correo, nombre del remitente (o la parte antes de la arroba), correo, el primer telefono de Costa Rica que aparezca en el texto, y el asunto mas el cuerpo sin el hilo citado como descripcion.
  - **Sin agrupar:** cada correo crea un lead, tambien si es la respuesta de un cliente que ya tiene uno; se ve como duplicado y el administrador lo fusiona.
- **WhatsApp:** Evolution API conectada por QR al celular de la empresa; su webhook llama a `POST /api/ingest/whatsapp` (`apps/api/src/ingest/whatsapp.ts`).
  - **No es oficial:** Evolution usa WhatsApp Web. WhatsApp puede bloquear el numero si detecta envios masivos; el sistema solo manda un aviso por asignacion.
  - **Clave:** header `x-ingest-key` (o `?key=` en la URL) igual a `EVOLUTION_WEBHOOK_SECRET`, comparado en tiempo constante. Clave mala: 401. Clave buena: siempre 200, para que Evolution no reintente. Sin el secreto la ruta responde 404.
  - **Que entra:** solo el evento `messages.upsert`. Se ignora lo que envia la empresa (`fromMe`), los grupos (`@g.us`), los estados (`@broadcast`), los canales (`@newsletter`), las reacciones y los mensajes borrados. Si el chat llega como `@lid`, el numero se toma de `remoteJidAlt` o `senderPn`; si no hay, se descarta.
  - **Texto:** `conversation`, `extendedTextMessage`, botones y listas usan su texto; imagenes, audios y documentos usan el pie o "Imagen sin texto". Los mensajes temporales y de una sola vista se desenvuelven.
  - **Un lead por cliente:** si el telefono (ultimos 8 digitos, como la deteccion de duplicados) tiene un lead que no esta Ganado ni Perdido, el mensaje entra a su bitacora como `MENSAJE` y el responsable (o, si aun no tiene, los administradores) recibe un aviso en la campana. Si no, se crea un lead Nuevo sin responsable. Un lead en No aplica (empleados, proveedores) tambien recibe los mensajes de su numero, pero sin aviso, para no abrir un lead nuevo cada vez que escriben. Un lead en Cliente no respondio tambien recibe los mensajes de su numero, y con aviso al responsable, para retomarlo con su historial.
  - **Reintentos:** el id del mensaje se guarda en `leads.externalRef` o `interactions.externalRef` (los dos unicos); un reintento no duplica nada.
  - **Aviso al vendedor:** al asignar un lead a un usuario con WhatsApp (pantalla Usuarios), el API manda por Evolution (`POST /message/sendText/{EVOLUTION_INSTANCE}`) el codigo, el cliente, la consulta, el enlace `wa.me` del cliente y el enlace al lead en `APP_URL` (`apps/api/src/notifications/whatsapp.ts`). Sale despues de guardar y sin esperar: si Evolution falla, solo se registra en el log. Nadie recibe aviso de una asignacion que hizo el mismo. **Pausado** desde 2026-12-08 con `ASSIGNMENT_NOTICES_ENABLED = false` en ese archivo.
  - **Puesta en marcha local:**
    1. En `.env`: `EVOLUTION_API_KEY` y `EVOLUTION_WEBHOOK_SECRET`.
    2. `docker compose --profile whatsapp up -d evolution` y abrir `http://localhost:8080/manager` con la `EVOLUTION_API_KEY`.
    3. Crear la instancia `atencion_cliente` y escanear el QR desde WhatsApp Business > Dispositivos vinculados.
    4. Configurar el webhook (reemplazar las claves):
       ```bash
       curl -X POST http://localhost:8080/webhook/set/atencion_cliente \
         -H "apikey: <EVOLUTION_API_KEY>" -H "Content-Type: application/json" \
         -d '{"webhook":{"enabled":true,"url":"http://host.docker.internal:8081/api/ingest/whatsapp","headers":{"x-ingest-key":"<EVOLUTION_WEBHOOK_SECRET>"},"events":["MESSAGES_UPSERT"]}}'
       ```
       Si la version de Evolution no reenvia `headers`, usar la URL con `?key=<EVOLUTION_WEBHOOK_SECRET>`.
- **Facebook e Instagram:** el webhook de una app de Meta llama a `/api/ingest/meta` (`apps/api/src/ingest/meta.ts`).
  - **Verificacion:** `GET` con `hub.mode=subscribe` y `hub.verify_token` igual a `META_VERIFY_TOKEN` devuelve `hub.challenge`. Sin el token, 404.
  - **Firma:** cada `POST` trae `X-Hub-Signature-256`, un HMAC-SHA256 del cuerpo crudo con `META_APP_SECRET`, comparado en tiempo constante. Firma mala: 401. Sin el secreto, 404. Un error de la BD o de Graph responde 500 para que Meta reintente.
  - **Chats:** `object = page` (Messenger) da canal Facebook e `instagram` da Instagram. Se ignoran los ecos de lo que responde la pagina, los mensajes borrados y los no soportados. Los adjuntos sin texto quedan como "Imagen sin texto" y los botones usan su titulo.
  - **Un lead por cliente:** no hay telefono, asi que el remitente se guarda en `leads.contactRef` (`facebook:<psid>` o `instagram:<igsid>`). Si tiene un lead abierto, el mensaje va a su bitacora como `MENSAJE`; si no, se crea uno Nuevo.
  - **Nombre:** con `META_PAGE_TOKEN` se pide a Graph (`name`, o `@username` en Instagram). Sin token o si Graph falla, queda "Facebook 543210" con el final del id.
  - **Lead Ads:** el cambio `leadgen` de la pagina trae solo el id; el formulario se lee de Graph (`field_data,platform`) con `META_PAGE_TOKEN`. `platform = ig` da canal Instagram. Nombre, correo, telefono y empresa van a sus campos; las preguntas propias del formulario, a la descripcion. Se reconoce por `externalRef = metalead:<id>` y un reintento no vuelve a consultar Graph.
  - **Puesta en marcha:**
    1. En developers.facebook.com crear una app tipo Empresa con los productos Messenger, Instagram y Webhooks, y conectarle la pagina de CRAISA (con la cuenta de Instagram profesional vinculada).
    2. Generar el token de la pagina con `instagram_basic`, `instagram_manage_messages`, `leads_retrieval`, `pages_manage_metadata`, `pages_messaging`, `pages_read_engagement` y `pages_show_list`, y pasarlo a uno de larga duracion.
    3. Variables `META_APP_SECRET`, `META_PAGE_TOKEN` y `META_VERIFY_TOKEN` en el servidor.
    4. En Webhooks, URL `https://<dominio>/api/ingest/meta` y el `META_VERIFY_TOKEN`. Suscribir la pagina a `leadgen`, `messages` y `messaging_postbacks`, y la cuenta de Instagram a `messages`.
    5. Mientras la app este en modo desarrollo, Meta solo manda los mensajes de personas con rol en la app. Para recibir los de cualquier cliente hay que publicarla, con la verificacion del negocio y la revision de esos permisos.

## Envio a Bitrix24

Los vendedores trabajan en Bitrix24: cada lead captado automaticamente se crea alla, sin cargarlo a mano (`apps/api/src/bitrix/`). Sin `BITRIX_WEBHOOK_URL` no se envia nada.

- **Conexion:** webhook entrante de Bitrix24 con permiso CRM. Se llama por REST con `POST <webhook>/<metodo>.json`. La URL lleva la clave: los errores nombran solo el metodo y nunca la URL.
- **Alta:** `crm.lead.add` con titulo `<canal>: <nombre>`, nombre, empresa, telefono, correo, la consulta y el codigo `LEAD-AAAA-####` en los comentarios, la etapa `BITRIX_STATUS_ID`, el origen segun `BITRIX_SOURCES` (y el nombre del canal en la descripcion del origen) y, si se define, el responsable `BITRIX_ASSIGNED_ID`. El id de Bitrix queda en `leads.bitrixId`.
- **Que se envia:** solo los leads automaticos creados con Bitrix configurado (`bitrixPending`). Los viejos y los cargados a mano nunca.
- **Mensajes repetidos:** el mensaje que se agrupa en un lead abierto va como comentario (`crm.timeline.comment.add`) a su lead de Bitrix, en el orden en que llego.
- **Cerrados o borrados en Bitrix:** antes de agrupar se consulta `crm.lead.get` (hasta 4 s). Si su `STATUS_SEMANTIC_ID` es `S` (convertido) o `F` (descartado), o Bitrix ya no lo tiene, el mensaje abre un lead nuevo. Si Bitrix no responde, se agrupa. Un comentario a un lead borrado alla se descarta en vez de reintentarse.
- **Sin esperar a Bitrix:** la captura responde al canal enseguida y el envio corre aparte; asi Meta, Evolution y el formulario web no se quedan esperando ni reintentan por demora.
- **Fallas:** la captura nunca falla por Bitrix. Lo que no salio queda pendiente y se reintenta cada `BITRIX_SYNC_SECONDS`. Antes de crear se busca por `ORIGINATOR_ID = crm-craisa` y `ORIGIN_ID = <id interno>`: si Bitrix lo creo pero no alcanzo a responder, no se duplica. Es el id (cuid) y no el codigo porque el codigo se repite entre las BD de desarrollo y produccion.
- **Un envio a la vez por lead:** `bitrixClaimedAt` reclama el lead con un `updateMany` atomico, para el alta y para los comentarios: salen una sola vez y en orden. El pendiente sigue marcado hasta que Bitrix confirma; si el proceso muere a medias (un redeploy), el reclamo vence a los 5 minutos y el reintento lo retoma.
- **Puesta en marcha:**
    1. En Bitrix24: *Recursos para desarrolladores* > *Otro* > *Webhook entrante*, con permiso CRM. Lo crea un administrador.
    2. Codigos de la etapa y de los origenes del portal: `crm.status.list` con `filter[ENTITY_ID]` igual a `STATUS` y a `SOURCE`. Cada portal tiene los suyos.
    3. Variables `BITRIX_WEBHOOK_URL`, `BITRIX_STATUS_ID` y `BITRIX_SOURCES` (opcional `BITRIX_ASSIGNED_ID`) en el servidor.

## Exportacion

Excel y CSV salen de la misma consulta y traen las mismas filas y columnas.

- **Columnas:** codigo, fecha de ingreso, nombre, empresa, telefono, correo, canal, linea, producto, descripcion, estado, responsable, proxima accion, fecha de proxima accion y ultima actualizacion.
- **Excel (.xlsx):** encabezado con la cantidad de registros, los filtros, la fecha y quien lo genero; columnas fijas, filtro automatico, color por estado y acciones vencidas en rojo. Las fechas son fechas de Excel, no texto.
- **CSV:** UTF-8 con BOM, separador punto y coma, fin de linea CRLF y fechas dd/mm/aaaa. Es lo que espera Excel con configuracion regional de Costa Rica (coma decimal): abre con doble clic, con acentos y columnas correctas.

## Variables de entorno

Se validan al arrancar en `apps/api/src/env.ts`; una invalida detiene el API con el motivo. `.env.example` explica como obtener cada una.

| Variable | Obligatoria | Para que |
|---|---|---|
| ADMIN_EMAIL, ADMIN_NAME, ADMIN_PASSWORD | Solo en el primer arranque | Primer administrador (`db:admin`) |
| APP_URL | No (`http://localhost:3000`) | Enlace al lead dentro del aviso por WhatsApp |
| BITRIX_ASSIGNED_ID | No | Responsable en Bitrix24 de los leads que se crean alla (id de usuario de Bitrix) |
| BITRIX_SOURCES | No | Origen de Bitrix24 por canal: `WHATSAPP=WEB,CORREO=EMAIL` |
| BITRIX_STATUS_ID | No (`NEW`) | Etapa de Bitrix24 donde entran los leads |
| BITRIX_SYNC_SECONDS | No (`60`) | Cada cuanto se reintenta lo que no salio a Bitrix24. Minimo 15 |
| BITRIX_WEBHOOK_URL | No | Webhook entrante de Bitrix24 (https). Activa el envio de leads |
| DATABASE_URL | Si | Conexion a PostgreSQL |
| EVOLUTION_API_KEY | No | Enviar avisos por WhatsApp. Minimo 16 caracteres |
| EVOLUTION_INSTANCE, EVOLUTION_URL | No (`atencion_cliente`, `http://localhost:8080`) | Instancia y direccion de Evolution |
| EVOLUTION_WEBHOOK_SECRET | No | Activa la captura de WhatsApp. Minimo 32 caracteres |
| INGEST_BUSINESS_LINE | No (`Sin clasificar`) | Linea de los leads automaticos |
| INGEST_WEB_SECRET | No | Activa la captura del sitio web. Minimo 32 caracteres |
| JWT_SECRET | Si | Firma de la sesion. Minimo 16 caracteres; 32 en produccion |
| MAIL_IMAP_FOLDER, MAIL_IMAP_HOST, MAIL_IMAP_PORT | No (`INBOX`, `imap.gmail.com`, `993`) | Servidor y carpeta del buzon |
| MAIL_IMAP_PASSWORD, MAIL_IMAP_USER | No | Activan la captura del correo; hacen falta las dos |
| MAIL_LOOKBACK_HOURS, MAIL_POLL_SECONDS | No (`48`, `60`) | Ventana y frecuencia de revision del correo |
| META_APP_SECRET, META_VERIFY_TOKEN | No | Activan la captura de Facebook e Instagram. Minimo 16 caracteres |
| META_GRAPH_VERSION | No (`v23.0`) | Version de Graph API |
| META_PAGE_TOKEN | No | Nombre del cliente y lectura de los formularios Lead Ads |
| NODE_ENV | No (`development`) | `production` activa la cookie Secure y los limites por IP |
| PORT | No (`8081`) | Puerto del API |
| TEST_DATABASE_URL | No | Base de las pruebas; sin ella se usa `craisa_test` en el servidor de DATABASE_URL |

## Despliegue

Antes de publicar con datos reales hace falta la aprobacion de TI (ver Alcance en el README).

### Railway

`railway.json` deja listo el servicio:

1. **Compila** con `npm run build`.
2. **Arranca** aplicando las migraciones (`db:deploy`), creando el primer administrador si hace falta (`db:admin`) y luego con `npm start`. Si una migracion falla, el servicio no arranca.
3. **Revision de salud** en `/api/health`. Esa ruta no consulta la base: que responda no garantiza que la base este bien.

Hay que agregar un servicio PostgreSQL con respaldos y definir las variables de entorno. Evolution, si se usa WhatsApp, va en un servicio aparte con su propia base.

### Cualquier otro servidor

1. Node 22.9 o superior y una base PostgreSQL administrada, con respaldos.
2. Variables DATABASE_URL, JWT_SECRET (32 caracteres o mas) y NODE_ENV=production, mas las de cada canal que se active. El archivo `.env` es opcional en el servidor.
3. Ejecutar `npm ci`, `npm run build` y `npm run db:deploy -w @craisa/api`; despues, `npm start` detras de HTTPS. El API confia en un solo proxy delante (`trust proxy = 1`).

### Primer administrador y usuarios

1. Definir ADMIN_EMAIL, ADMIN_NAME y ADMIN_PASSWORD (8 caracteres o mas, con letras y numeros) y ejecutar `npm run db:admin -w @craisa/api`. Solo crea el usuario si no existe y nunca cambia uno existente, asi que puede quedar en el comando de arranque; despues de ingresar se borra ADMIN_PASSWORD.
2. Los vendedores solicitan acceso desde el login y el administrador los aprueba, o los crea desde **Usuarios**.
3. El seed se niega a correr con NODE_ENV=production.
