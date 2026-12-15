# CRAISA - Gestion y seguimiento de leads comerciales

CRM web para centralizar las consultas comerciales que recibe CRAISA, repartirlas entre los vendedores, darles
seguimiento y generar informacion para Mercadeo y Ventas. El repositorio trae **solo datos ficticios**.

| Funcion | Donde esta |
|---|---|
| Registro de consultas | `Nuevo lead`: contacto, canal, fecha de ingreso, linea y producto, descripcion, responsable y proxima accion. Avisa si el cliente ya tiene un lead |
| Captura automatica | Correo, Facebook, Instagram, sitio web y WhatsApp crean el lead solos, como Nuevo y sin responsable. Cada canal se activa con sus variables de entorno |
| Consulta y busqueda | `Leads`: tabla, tablero y calendario sobre los mismos filtros; busqueda rapida con Ctrl+K desde cualquier pantalla |
| Seguimiento | Detalle del lead: estado, bitacora con notas y capturas, proxima accion y responsable |
| Prioridad y duplicados | Puntaje de 0 a 100 por lead abierto; aviso de clientes repetidos y fusion de leads (administrador) |
| Dashboard | `Inicio`: acciones del dia, totales, embudo, canal, linea, tasa de cierre, tiempo de respuesta y comparacion con el periodo anterior |
| Exportacion | `Exportar a Excel` descarga los registros filtrados (.xlsx) |
| Notificaciones | Campana con asignaciones, leads automaticos, actividad y acciones vencidas |
| Usuarios y acceso | Solicitud de acceso con aprobacion, enlace para restablecer la contrasena, roles Administrador y Vendedor |
| Administracion | `Auditoria`, `Productos` y `Usuarios`, solo para administradores |

## Tecnologias

- **Monorepo** con npm workspaces: `apps/api`, `apps/web`, `packages/shared`.
- **TypeScript** en todo el codigo.
- **Front:** React 19, Vite, Tailwind CSS 4, componentes accesibles sobre Radix, TanStack Query, React Hook Form y Recharts.
- **API:** Express 5 y Prisma 6 sobre PostgreSQL.
- **Validacion:** Zod; los mismos esquemas sirven al front y al API.
- **Pruebas:** Vitest con Supertest para el API y Playwright para los flujos completos.
- **Lint:** oxlint.

La justificacion de cada eleccion esta en [docs/documentacion-tecnica.md](docs/documentacion-tecnica.md).

## Requisitos

- Node.js 22.9 o superior.
- PostgreSQL 15 o superior: instalado localmente, o con Docker Desktop y el servicio `db` de `docker-compose.yml` (PostgreSQL 17).
- Google Chrome, solo para las pruebas e2e.

## Puesta en marcha

```bash
npm install
docker compose up -d db       # solo si se usa la base en Docker
cp .env.example .env          # y completar DATABASE_URL y JWT_SECRET
npm run db:migrate            # crea las tablas
npm run db:seed               # carga los datos ficticios
npm run dev                   # API en :8081 y web en http://localhost:3000
```

Con la base en Docker, `DATABASE_URL="postgresql://craisa:craisa@localhost:5432/craisa_leads"`.

`npm run db:seed` **borra todo** lo que haya en la base configurada antes de cargar los datos ficticios.

### Usuarios de demostracion

Todos usan la contrasena `Craisa2026!`. Los crea el seed; en desarrollo, la pantalla de ingreso ofrece dos de ellos con un clic.

| Correo | Rol | Ve |
|---|---|---|
| admin@craisa.test | Administrador (Mercadeo) | Todo: leads, dashboard, exportacion, auditoria, productos y usuarios |
| carlos.mora@craisa.test, diego.vargas@craisa.test, laura.jimenez@craisa.test | Vendedor | Solo sus leads |

## Comandos

| Comando | Que hace |
|---|---|
| `npm run dev` | API y web en modo desarrollo |
| `npm run lint` | oxlint |
| `npm run typecheck` | TypeScript en los tres paquetes |
| `npm test` | Pruebas unitarias y de API (BD `craisa_test`) |
| `npm run test:e2e` | Pruebas Playwright (BD `craisa_test`, puertos 8191 y 3101) |
| `npm run test:todo` | typecheck, pruebas y e2e |
| `npm run build` | Compila la web en `apps/web/dist` |
| `npm start` | API en :8081, que tambien sirve la web compilada (requiere `npm run build` antes) |
| `npm run db:migrate` | Crea y aplica migraciones en desarrollo |
| `npm run db:seed` | Borra los datos y carga los ficticios |
| `npm run db:reset` | Borra la base, aplica todas las migraciones y ejecuta el seed |

Si el API dice `Can't reach database server at localhost:5432`, la base esta apagada: ver
[Problemas conocidos](docs/mantenimiento.md#problemas-conocidos-y-solucion).

## Documentacion

- [Acta de verificacion de entrega](docs/acta-aceptacion.md)
- [Documentacion tecnica](docs/documentacion-tecnica.md)
- [Guia de mantenimiento](docs/mantenimiento.md)
- [Guion de la demostracion](docs/guion-demo.md)
- [Manual de usuario](docs/manual-usuario.md)
- [Modelo de datos](docs/modelo-datos.md)
- [Pruebas y limitaciones](docs/pruebas-y-limitaciones.md)

## Alcance

Incluye la captura desde correo, Facebook, Instagram, sitio web y WhatsApp. No incluye integracion con ERP ni
inventarios, cotizaciones automaticas ni carga masiva desde Excel.

El aviso por WhatsApp al vendedor cuando se le asigna un lead esta programado pero **pausado** desde el 08/12/2026:
por ahora el aviso llega solo a la campana.

El repositorio trae la configuracion para desplegar en Railway (`railway.json`). Antes de usarlo con datos reales, CRAISA debe:

- confirmar que no existe ya un CRM que deba usarse;
- aprobar el alojamiento, las credenciales y los respaldos;
- pasar por la revision de TI.
