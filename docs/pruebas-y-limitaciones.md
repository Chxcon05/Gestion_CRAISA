# Pruebas y limitaciones

## Entorno

| Elemento | Detalle |
|---|---|
| Sistema | Windows 11, Node.js 26.14, PostgreSQL 17.12 en Docker |
| Base de pruebas | `craisa_test`, separada de la de desarrollo (se migra y se limpia en cada corrida) |
| Navegador e2e | Google Chrome de escritorio, configuracion regional es-CR |
| Fecha de la corrida | 15/12/2026, sobre el commit `d615222` |

## Como ejecutarlas

```bash
npm run lint        # oxlint
npm run test:todo   # typecheck + pruebas unitarias y de API + e2e
npm run build       # compilacion de la web
```

## Resultados

| Suite | Pruebas | Resultado |
|---|---|---|
| Lint (oxlint) | Todo `apps/` y `packages/` | 0 errores, 0 avisos |
| Typecheck (tsc estricto) | shared, api y web | Sin errores |
| `packages/shared`: reglas de validacion | 28 | 28 aprobadas |
| `apps/api`: API contra PostgreSQL | 128 | 125 aprobadas, 3 omitidas a proposito |
| `apps/web`: e2e con Playwright | 13 | 13 aprobadas |
| Build de produccion | - | Correcto; archivo principal de 250 KB (80 KB gzip), mas React (316 KB) y formularios (94 KB) en archivos aparte |

Las 3 omitidas son las del aviso por WhatsApp al asignar un lead, que esta pausado. Se reactivan junto con la funcion (ver la [guia de mantenimiento](mantenimiento.md#reactivar-el-aviso-por-whatsapp-al-asignar)).

### Cobertura funcional

| Requisito | Pruebas que lo cubren |
|---|---|
| Acceso por rol | api: vendedor solo ve lo suyo (404 en leads ajenos), no asigna a otros, solo ADMIN borra y gestiona usuarios, usuario desactivado pierde acceso. e2e: vendedor sin menu de administracion y con 403 en /api/users |
| Auditoria | api: solo el admin la consulta, orden, filtros y accion desconocida |
| Busqueda y filtros | api: texto, estado, canal, linea, fechas, paginacion y orden. e2e: filtro por canal reflejado en la URL y conteo en las pestanas |
| Captura automatica | api: correo (boletines, hilo citado, sin duplicar), Meta (firma, chats, formularios, reintentos), sitio web (clave, campo trampa, linea sugerida) y WhatsApp (un lead por cliente, reintentos, grupos, formato @lid). Los servicios externos se simulan |
| Catalogo | api: crear, renombrar, desactivar, eliminar y rechazo si hay leads |
| Codigo unico | api: secuencia `LEAD-2026-0001`, `0002` |
| Dashboard | api: conteos por estado, canal, linea y semana dentro del rango; sin periodo coincide con el listado; granularidad y tiempo de respuesta. e2e: enlace al listado filtrado |
| Duplicados y fusion | api: telefono en otro formato, lead de un companero, fusion con bitacora, capturas y avisos. e2e: aviso al registrar |
| Exportacion | api: CSV con BOM, `;`, CRLF y formulas neutralizadas; Excel con encabezado, filtros y datos tipados; alcance por rol. e2e: descarga con el mismo numero de filas que el listado |
| Notificaciones | api: asignacion, actividad, reasignacion, lectura y vencidas. e2e: el vendedor la recibe y la abre |
| Prioridad | api: puntaje guardado, recalculo al cambiar de etapa y orden |
| Registro con campos obligatorios y validacion | shared: obligatorios, telefono o correo, canal invalido. api: errores por campo, producto fuera de la linea. e2e: formulario vacio y registro completo |
| Seguimiento | api: cambio de estado con bitacora, motivo obligatorio al perder, linea y producto obligatorios al avanzar, No aplica y Cliente no respondio, notas con capturas, proxima accion, completarla y reasignacion. e2e: cambio de estado con nota, perdido con motivo y clasificar al asignar, al cambiar el estado y desde el tablero |
| Seguridad de sesion | api: cookie httpOnly, mismo mensaje con correo inexistente o contrasena mala, 401 sin sesion, vencimiento por inactividad, renovacion y tope de 8 horas. e2e: aviso, seguir conectado, cierre y regreso a la pagina; varias pestanas |
| Solicitud de acceso y contrasenas | api: dominio, telefono, aprobacion, enlace vencido, anulado o usado, cierre de sesiones. e2e: solicitud, aprobacion e ingreso; enlace y contrasena nueva |
| Tablero y calendario | api: limite de 50, alcance, mes y vencidos. e2e: mover un lead de etapa |

### Revision manual

Hecha en noviembre de 2026; no se ha repetido completa con las pantallas agregadas despues (modo oscuro, solicitud de acceso, restablecer contrasena, busqueda rapida).

- Pantallas revisadas en Chrome a 1440 px y en emulacion movil real a 375 px: login, dashboard, listado, detalle y formulario.
- Consola del navegador sin errores.
- Navegacion completa por teclado en dialogos, menus y filtros (componentes Radix).

## Limitaciones conocidas

- **Archivos adjuntos.** La bitacora acepta capturas (PNG, JPG o WebP); no hay adjuntos de otro tipo, como cotizaciones en PDF. Las capturas se guardan en la base y la hacen crecer.
- **Aviso por WhatsApp al asignar.** Pausado desde el 08/12/2026. La solicitud de acceso y la pantalla Usuarios todavia dicen que el numero recibe el aviso de cada lead.
- **Contrasenas.** El sistema no envia correos: el enlace para restablecerla lo genera y lo hace llegar un administrador. Tampoco hay inicio de sesion unico con las cuentas corporativas.
- **Despliegue.** El repositorio trae la configuracion de Railway, pero los respaldos y el monitoreo no estan configurados en el: dependen del alojamiento que apruebe TI.
- **Duplicados.** Se avisa cuando el telefono o el correo ya existen, pero no se bloquea el registro: lo decide el vendedor. Solo el administrador puede fusionar dos leads, y la fusion no se puede deshacer.
- **Exportacion.** Limitada a 10 000 filas por archivo, sin aviso si se llega al limite.
- **Graficos.** El dashboard cuenta leads por fecha de ingreso y por su estado actual. No mide la conversion entre etapas.
- **Importacion.** No hay carga masiva desde Excel: los leads se registran uno por uno o entran por las integraciones.
- **Integraciones.** Los leads entran solos desde el correo info@craisa.com, Facebook e Instagram (mensajes y formularios Lead Ads), el sitio web y WhatsApp. Las llamadas, ferias y visitas se registran a mano, y no hay integracion con ERP ni inventarios. Los comentarios publicos en las publicaciones no crean leads.
- **Leads automaticos repetidos.** Los mensajes de chat se agrupan en el lead del cliente; los correos y los formularios crean un lead cada uno, aunque sean respuestas del mismo cliente. Se ven como duplicados y el administrador los fusiona.
- **Lineas y productos.** Son las secciones y equipos del sitio web de CRAISA. Si cambia el catalogo, Mercadeo los ajusta en **Productos**.
- **Listado.** No se actualiza solo: se usa **Recargar**. La campana si se actualiza cada minuto.
- **Tablero.** Muestra hasta 50 leads por columna; el resto se ve en la tabla. En el celular no se arrastra: se usa el menu Mover a.
- **Validacion cruzada.** La regla "telefono o correo" se muestra solo cuando el resto del formulario ya es valido, por como evalua Zod las reglas que combinan campos.
- **WhatsApp.** Evolution no es un canal oficial: usa WhatsApp Web y el numero puede ser bloqueado si detecta envios masivos.

## Mejoras futuras sugeridas

1. Confirmar con CRAISA si existe un CRM corporativo antes de seguir invirtiendo en este desarrollo.
2. Recordatorios por correo de las proximas acciones vencidas.
3. Reportes de embudo: conversion por etapa y resultados por vendedor.
4. Inicio de sesion unico con Microsoft 365 o Google Workspace, y envio del enlace de contrasena por correo.
5. Plantillas de respuesta rapida para WhatsApp y correo.
6. Adjuntos en PDF en la bitacora y vinculo con las cotizaciones del ERP.
