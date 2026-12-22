# Modelo de datos

PostgreSQL con Prisma. El esquema fuente es `apps/api/prisma/schema.prisma` y las migraciones estan en `apps/api/prisma/migrations/`.

```mermaid
erDiagram
  USER |o--o{ LEAD : "responsable"
  USER |o--o{ LEAD : "registra"
  USER |o--o{ INTERACTION : "escribe"
  USER |o--o{ AUDIT_LOG : "genera"
  USER ||--o{ NOTIFICATION : "recibe"
  USER |o--o{ NOTIFICATION : "provoca"
  BUSINESS_LINE ||--o{ PRODUCT : "agrupa"
  BUSINESS_LINE ||--o{ LEAD : "clasifica"
  PRODUCT |o--o{ LEAD : "interes"
  LEAD ||--o{ INTERACTION : "bitacora"
  LEAD ||--o{ NOTIFICATION : "avisa"
  INTERACTION ||--o{ ATTACHMENT : "capturas"
```

## Tablas

| Tabla | Campos principales | Proposito |
|---|---|---|
| `attachments` | id, interactionId, mimeType, size, data, createdAt | Capturas adjuntas a una nota. Van en la base y no en disco porque el servicio web de Railway no tiene volumen. |
| `audit_logs` | id, userId, action, detail, createdAt | Acciones sensibles: ver la lista en [Auditoria](#auditoria). |
| `business_lines` | id, name (unico), active | Lineas de negocio. Las define Mercadeo; el seed trae las secciones del sitio web. |
| `interactions` | id, leadId, userId, type, content, fromStatus, toStatus, externalRef (unico), bitrixPending, createdAt | Bitacora: creacion, notas, cambios de estado, reasignaciones, acciones completadas y mensajes del cliente por Facebook, Instagram o WhatsApp (`externalRef` es el id del mensaje; `bitrixPending`, que falta copiarlo como comentario a Bitrix24). |
| `lead_sequences` | year, last | Ultimo numero usado por anio: los codigos nunca se repiten. |
| `leads` | ver detalle abajo | Consulta comercial. |
| `notifications` | id, userId, actorId, leadId, type, message, readAt, createdAt | Avisos de la campana. Nadie recibe aviso de lo que hizo el mismo; las acciones vencidas se calculan, no se guardan. |
| `products` | id, name, businessLineId, active | Productos de cada linea (unico por linea + nombre). |
| `users` | ver detalle abajo | Usuarios internos, su rol y su acceso. |

### `leads`

| Campo | Tipo | Obligatorio | Nota |
|---|---|---|---|
| code | texto unico | automatico | `LEAD-AAAA-####`, secuencial por anio |
| entryDate | fecha | si | Fecha de ingreso de la consulta |
| contactName | texto | si | Nombre |
| company | texto | no | Empresa |
| phone / email | texto | al menos uno | Contacto. Los leads que entran por un chat de Facebook o Instagram no traen ninguno de los dos |
| channel | enum Channel | si | Canal de origen |
| businessLineId | FK | si | Linea de negocio |
| productId | FK | no | Debe pertenecer a la linea; se vacia si cambia la linea |
| description | texto | si | Descripcion de la consulta |
| status | enum LeadStatus | si | Por defecto NUEVO |
| assignedToId | FK usuario | si en el formulario | Responsable. Vacio en los leads automaticos sin repartir y cuando se elimina al usuario |
| createdById | FK usuario | automatico | Quien lo registro; vacio en los leads automaticos |
| nextAction / nextActionAt | texto / fecha | no | Proxima accion; si hay fecha, hay descripcion. No se admite en NO_APLICA, NO_RESPONDIO ni PERDIDO |
| lossReason | texto | si es PERDIDO | Motivo de perdida |
| autoCaptured | booleano | automatico | Verdadero si el lead entro solo por un canal digital |
| contactRef | texto | automatico | Quien escribe por Messenger o Instagram (`facebook:<psid>`, `instagram:<igsid>`); agrupa sus mensajes en el mismo lead |
| externalRef | texto unico | automatico | Id del mensaje, correo o formulario de origen; evita duplicar si el canal reintenta |
| score | entero | automatico | Puntaje de prioridad de 0 a 100; 0 en los leads cerrados. El arranque del API completa los que falten |
| bitrixId | entero | automatico | Id del lead en Bitrix24; vacio si no se envio |
| bitrixPending | booleano | automatico | Falta crearlo en Bitrix24; solo en leads automaticos creados con Bitrix configurado |
| bitrixClaimedAt | fecha-hora | automatico | Envio a Bitrix24 en curso; si el proceso muere a medias, vence a los 5 minutos y se retoma |
| createdAt / updatedAt | fecha-hora | automatico | `updatedAt` es la fecha de ultima actualizacion |

### `users`

| Campo | Nota |
|---|---|
| name, email (unico), passwordHash | Datos de ingreso; la contrasena se guarda con bcrypt |
| role | ADMIN o VENDEDOR |
| active | Desactivar corta el acceso de inmediato |
| pending | Solicitud de acceso sin revisar. Distingue al que espera aprobacion del que se desactivo a proposito |
| department | Lo elige el vendedor al solicitar acceso; opcional para los demas |
| whatsapp | Solo digitos, con codigo de pais (`50688887777`). Es el numero para el aviso de asignacion, hoy pausado |
| sessionVersion | Va dentro de la cookie de sesion; sube al cambiar la contrasena y asi cierra las sesiones abiertas |
| resetTokenHash / resetTokenExpiresAt | SHA-256 y vencimiento del enlace para restablecer la contrasena; el enlace en claro no se guarda |

## Enumeraciones

| Enum | Valores |
|---|---|
| `Channel` | CORREO, FACEBOOK, FERIA, INSTAGRAM, LLAMADA, OTRO, SITIO_WEB, VISITA_COMERCIAL, WHATSAPP |
| `Department` | AGRICOLA, AGRICULTURA_PRECISION, CONSTRUCCION, MOVIMIENTO_CARGA |
| `InteractionType` | ACCION_COMPLETADA, ASIGNACION, CAMBIO_ESTADO, CREACION, MENSAJE, NOTA |
| `LeadStatus` | NUEVO, ASIGNADO, CONTACTADO, EN_SEGUIMIENTO, OPORTUNIDAD, GANADO, PERDIDO, NO_RESPONDIO, NO_APLICA (orden del embudo) |
| `NotificationType` | ACTIVIDAD, ASIGNACION, LEAD_AUTOMATICO |
| `Role` | ADMIN, VENDEDOR |

Las etiquetas visibles de cada valor estan en `packages/shared/src/enums.ts`.

### Estados cerrados

| Estado | Pide motivo | Admite proxima accion | Cuenta en la tasa de cierre | Si el cliente vuelve a escribir por chat |
|---|---|---|---|---|
| GANADO | No | Si | Si | Abre un lead nuevo |
| NO_APLICA | No | No | No | Entra al mismo lead, sin aviso |
| NO_RESPONDIO | No | No | No | Entra al mismo lead y avisa al responsable |
| PERDIDO | Si | No | Si | Abre un lead nuevo |

## Auditoria

`audit_logs.action` es texto libre; los valores que escribe el API estan en `AUDIT_ACTIONS` (`packages/shared/src/enums.ts`):

- **Acceso:** CONTRASENA_RESTABLECIDA, ENLACE_CONTRASENA, LOGIN, REGISTRO_SOLICITADO.
- **Catalogo:** LINEA_ELIMINADA, PRODUCTO_ELIMINADO.
- **Exportaciones:** EXPORTACION_CSV, EXPORTACION_EXCEL.
- **Leads:** LEAD_AUTOMATICO, LEAD_ELIMINADO, LEAD_FUSIONADO.
- **Usuarios:** USUARIO_ACTUALIZADO, USUARIO_APROBADO, USUARIO_CREADO, USUARIO_ELIMINADO.

IMPORTACION sigue en la lista para poder leer registros viejos; hoy ninguna funcion lo escribe. El registro y la edicion de un lead no van a la auditoria.

## Reglas

- **Validacion.** Esta en `packages/shared/src/schemas.ts` y el API la repite en el servidor.
- **Cambios de estado.** Entran por `POST /leads/:code/status`, y cada uno deja una entrada `CAMBIO_ESTADO` con el estado anterior y el nuevo. La unica excepcion es el primer reparto: asignar un lead Nuevo sin responsable lo pasa a Asignado y queda en la entrada `ASIGNACION`.
- **Linea y producto al avanzar.** Pasar a Asignado, Contactado, En seguimiento, Oportunidad o Ganado exige linea clasificada y producto, si la linea tiene productos activos (`interestErrors` en `packages/shared/src/schemas.ts`). El registro manual con un estado inicial avanzado no lo exige: se pide en el siguiente cambio.
- **Fecha de ultima actualizacion.** `updatedAt` cambia con cualquier edicion, cambio de estado, nota o mensaje del cliente.
- **Fechas sin hora.** `entryDate` y `nextActionAt` usan columnas `date`, asi la zona horaria no las desplaza.
- **Borrado de un lead.** Elimina tambien su bitacora, sus capturas y sus notificaciones (cascade).
- **Borrado de un usuario.** Sus leads quedan sin responsable, la bitacora y la auditoria se conservan sin autor, y sus notificaciones se borran. Para quitar solo el acceso, se desactiva.
- **Borrado del catalogo.** Una linea o un producto con leads no se puede eliminar, solo desactivar.

## Indices

- **`attachments`:** interactionId.
- **`audit_logs`:** createdAt.
- **`interactions`:** (leadId, createdAt), para mostrar la bitacora; externalRef, unico.
- **`leads`:** assignedToId, bitrixPending, businessLineId, channel, contactRef, entryDate, nextActionAt, score y status, que son los campos de los filtros, el orden y el dashboard; code y externalRef, unicos.
- **`notifications`:** (userId, createdAt).
- **`users`:** email y resetTokenHash, unicos.
