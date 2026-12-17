# Manual de usuario

## Ingresar

Abra el sistema, escriba su correo y su contrasena, y pulse **Ingresar**. La sesion dura 8 horas como maximo y, por seguridad, se cierra sola tras 30 minutos sin usar el sistema. Un minuto antes aparece un aviso: pulse **Seguir conectado** para continuar. Si se cierra, al ingresar de nuevo vuelve a la pagina donde estaba, pero lo que no haya guardado se pierde. Para salir, use el menu con su nombre (arriba a la derecha) y elija **Cerrar sesion**.

Lo que puede ver y hacer depende de su rol:

- **Administrador (Mercadeo):** todos los leads, el dashboard, la exportacion, la auditoria, los productos y los usuarios.
- **Vendedor:** solo los leads asignados a usted o registrados por usted.

### Solicitar acceso

Si no tiene cuenta, pulse **Solicitar acceso** en la pantalla de ingreso y complete:

- nombre completo;
- correo corporativo (solo `@craisa.com`);
- departamento;
- WhatsApp empresarial, con el formato +506 8888-7777;
- contrasena: minimo 8 caracteres, con letras y numeros.

La cuenta queda pendiente hasta que un administrador la apruebe. Si intenta entrar antes, el sistema le dice que espera aprobacion.

### Si olvido la contrasena

Pida a un administrador un enlace para restablecerla. Abralo, escriba la contrasena nueva dos veces y pulse **Guardar contrasena**. El enlace sirve una sola vez y vence en 24 horas. Al cambiarla se cierran las sesiones que tenga abiertas en otros equipos.

## Moverse por el sistema

- **Barra superior:** **Inicio** y **Leads**; el administrador ve ademas **Auditoria**, **Productos** y **Usuarios**. El numero rojo junto a Leads es la cantidad de acciones vencidas. En el celular, el menu esta en el boton de la izquierda.
- **Busqueda rapida:** pulse **Buscar leads...** o **Ctrl+K** desde cualquier pantalla. Escriba parte del nombre, la empresa, el codigo, el correo o el telefono y elija con las flechas y Enter. Tambien sirve para ir a otra seccion.
- **Modo oscuro:** el boton de la luna o el sol. Se recuerda en ese navegador.

## Registrar una consulta

1. Pulse **Nuevo lead** en la barra superior (en el celular, el boton **+**).
2. Complete los campos marcados con asterisco. Debe indicar al menos un telefono o un correo.
   - **Contacto:** nombre, empresa, telefono y correo.
   - **Origen e interes:** elija el canal tocando su ficha; luego la fecha de ingreso (por defecto, hoy), la linea de negocio, el producto (opcional, depende de la linea) y la descripcion.
   - **Asignacion y seguimiento:** responsable, estado inicial y, si ya la conoce, la proxima accion con su fecha (hoy o despues). Un vendedor solo registra leads a su nombre.
3. Pulse **Registrar lead**. El sistema le asigna un codigo `LEAD-AAAA-####` y abre su detalle.

Si falta un dato o tiene un formato invalido, el campo se marca en rojo con el motivo.

- **Clientes repetidos:** al escribir el telefono o el correo, si ya existe un lead con ese dato aparece un aviso amarillo con su codigo, estado y responsable, aunque lo atienda otro vendedor. El telefono se compara por sus ultimos 8 digitos, asi que +506 8888-1234 y 88881234 cuentan como el mismo. El aviso no impide registrar, y tambien se muestra en el detalle del lead.
- **Fusionar (solo Administrador):** en el aviso del detalle, **Fusionar** junto al lead repetido abre una comparacion de los dos. Elija cual se conserva y pulse **Fusionar**: la bitacora, las capturas y los avisos del otro pasan al conservado, que solo toma del otro los datos que le falten (correo, empresa, telefono, producto, proxima accion). El otro lead se elimina y no se puede deshacer.

## Leads automaticos

Las consultas que llegan por estos canales entran solas cuando el canal esta activado en el servidor:

- **Correo:** los mensajes a info@craisa.com. No entran boletines ni respuestas automaticas. Cada correo crea un lead.
- **Facebook e Instagram:** los mensajes privados y los formularios de anuncios. Los comentarios en publicaciones no entran.
- **Sitio web:** el formulario Contactenos. Cada envio crea un lead.
- **WhatsApp:** los mensajes al numero de la empresa.

Llegan como **Nuevo**, **sin responsable** y con la etiqueta **Automatico** junto al canal, y todos los administradores reciben un aviso en la campana. Suelen entrar en "Sin clasificar" y sin producto. El administrador abre el lead y elige el responsable: si falta la linea de negocio o el producto, el sistema los pide en ese momento, y el lead pasa a **Asignado**.

Si un cliente manda varios mensajes seguidos por Facebook, Instagram o WhatsApp, los siguientes van a la bitacora de su lead como "Cliente escribio", sin crear otro. Cuando ese lead ya se cerro como Ganado o Perdido, el mensaje abre uno nuevo.

## Buscar y filtrar

En **Leads**:

- **Buscar:** escriba parte del nombre, la empresa, el codigo, el correo o el telefono.
- **Pestanas de estado:** arriba de la tabla, cada estado muestra cuantos leads tiene. Pulse uno para ver solo esos.
- **Filtrar:** por **Canal** o **Linea** (puede marcar varios valores) o por **Fecha de ingreso**. El administrador filtra tambien por responsable, incluido **Sin asignar**.
- **Seguimiento:** los botones **Vencidas**, **Para hoy** y **Esta semana** (los proximos 7 dias) muestran los leads abiertos segun la fecha de su proxima accion.
- **Ordenar:** pulse el titulo de una columna.
- **Prioridad:** cada lead abierto tiene un puntaje de 0 a 100 (Alta desde 80, Media desde 60) segun la etapa, el canal, si es una empresa, si tiene producto, si dejo telefono y correo y si la consulta es detallada. Ordene por **Prioridad** para atender primero los mas prometedores; deje el cursor sobre la etiqueta para ver de donde salio cada punto. Los leads cerrados no tienen prioridad.
- **Limpiar filtros** los quita todos.
- **Recargar:** trae los leads y mensajes nuevos sin perder los filtros. El listado no se actualiza solo.
- **Tabla, Tablero y Calendario:** el selector junto a los filtros cambia la forma de ver los mismos leads filtrados.
  - **Tablero:** una columna por estado. Arrastre una tarjeta a otra columna para cambiar su estado, o use el boton **...** de la tarjeta y **Mover a** (en el celular es la unica forma). Al moverla a Perdido se pide el motivo, y si le falta linea o producto se piden antes de avanzar. Cada columna muestra hasta 50 leads; el enlace del final abre el resto en la tabla.
  - **Calendario:** las proximas acciones de los leads abiertos en su fecha. Las vencidas aparecen en rojo en el dia de hoy. Use las flechas para cambiar de mes y **Hoy** para volver; en el celular se ve como una lista por dia.

Los filtros quedan en la direccion de la pagina: puede guardarla en favoritos o enviarla a un companero.

## Dar seguimiento

En el detalle del lead:

- **Contactar:** los iconos **Llamar**, **WhatsApp** y **Correo** abren la llamada, el chat o el correo con el cliente.
- **Actualizar estado:** elija el nuevo estado y, si quiere, escriba una nota. Tambien puede pulsar directamente una etapa en la linea de etapas o una de las salidas: **Marcar como perdido**, **Cliente no respondio** o **No aplica**. Si el lead no tiene linea de negocio y producto, hay que elegirlos ahi mismo para guardar; Nuevo, Perdido, Cliente no respondio y No aplica no los piden. Si la linea no tiene productos en el catalogo, basta con la linea.
- **Agregar nota:** registre llamadas, correos o acuerdos. Puede pegar capturas del chat con Ctrl+V, arrastrarlas o usar **Adjuntar captura** (hasta 4 imagenes por nota). Cada nota guarda el autor y la hora.
- **Proxima accion:** pulse **Definir** o **Cambiar**, describa la accion y la fecha. Si la fecha pasa y el lead sigue abierto, se marca como vencida en rojo. Cuando la haya hecho, pulse **Marcar como completada**: queda en la bitacora y la tarjeta se vacia para que defina la siguiente. En el listado, el boton con el visto junto a cada accion hace lo mismo sin abrir el lead.
- **Responsable (solo Administrador):** elijalo en su tarjeta; se guarda al momento y se le avisa al nuevo responsable. Si es el primero y al lead le falta linea o producto, se piden antes de asignarlo.
- **Linea de negocio y producto:** se cambian en la misma pantalla y se guardan al elegir. Al cambiar la linea, el producto se vacia.
- **Editar:** cambie los demas datos: contacto, canal, fecha de ingreso y descripcion.
- **Eliminar (solo Administrador):** el icono de la papelera borra el lead con toda su bitacora y no se puede deshacer.

La **Bitacora de gestion** muestra todo el historial, del mas reciente al mas antiguo. La fecha de actualizacion cambia con cada gestion.

### Como cerrar un lead

| Estado | Cuando usarlo | Que pasa |
|---|---|---|
| **Ganado** | Se concreto la venta | Cuenta como ganado en la tasa de cierre |
| **Perdido** | El cliente no compro | Pide el motivo, quita la proxima accion y cuenta en la tasa de cierre |
| **Cliente no respondio** | No contesto los intentos de contacto | Quita la proxima accion y no cuenta en la tasa de cierre. Si vuelve a escribir por Facebook, Instagram o WhatsApp, el mensaje entra al mismo lead y avisa al responsable |
| **No aplica** | Escribio alguien que no es cliente, como un empleado o un proveedor | Quita la proxima accion y no cuenta en la tasa de cierre. Si vuelve a escribir, el mensaje entra al mismo lead sin avisar a nadie |

Un lead cerrado se puede retomar: cambie primero el estado.

## Inicio (dashboard)

- **Periodo:** por defecto **Todo**, que cuenta los mismos leads que el listado sin filtros. Tambien puede elegir 7, 30 o 90 dias, el anio en curso o un rango personalizado; en ese caso se cuentan los leads por su fecha de ingreso y cada cifra se compara con el periodo anterior del mismo largo.
- **Indicadores:** leads registrados, nuevos sin atender, oportunidades y tasa de cierre (ganados entre ganados y perdidos).
- **Leads ingresados:** grafico por dia, semana o mes; la linea punteada es el periodo anterior.
- **Tu dia:** acciones vencidas, para hoy y de los proximos 7 dias. No depende del periodo elegido. Pulse una para ver esos leads.
- **Embudo comercial:** cuantos leads hay en cada etapa y que porcentaje representan; los cerrados van aparte.
- **Canal de origen** y **Linea de negocio:** de donde llegan las consultas y que interesa.
- **Tiempo de respuesta:** promedio desde que entra un lead hasta que se marca Contactado, el porcentaje atendido en menos de 24 horas y cuantos siguen sin contactar. Se ve por canal y, para el administrador, tambien por vendedor. Los leads registrados ya contactados no cuentan, porque no hubo espera que medir.
- **Agenda:** las proximas acciones, vencidas y de los proximos 7 dias.
- **Exportar:** descarga en Excel los leads del periodo.
- **Ir al detalle:** pulse una barra o una fila para abrir el listado con ese filtro aplicado.

## Notificaciones

La campana de la barra superior muestra un numero rojo con los avisos sin leer. Pulse la campana para ver los ultimos 20:

- **Le asignaron un lead:** alguien lo registro o lo reasigno a su nombre.
- **Lead nuevo desde un canal digital:** entro solo y espera responsable. Lo reciben los administradores.
- **Actividad en sus leads:** el cliente volvio a escribir, u otra persona cambio el estado, agrego una nota o completo la proxima accion.

Pulse un aviso para abrir el lead; queda marcado como leido. **Marcar todas como leidas** limpia el contador. Si tiene acciones vencidas, arriba aparece un aviso rojo que abre el listado con esos leads. La campana se actualiza sola cada minuto.

## Exportar a Excel

En **Leads**, aplique los filtros que necesite y pulse **Exportar a Excel**. El archivo (.xlsx) trae exactamente los registros filtrados, hasta 10 000: arriba indica cuantos son, con que filtros y quien lo genero; los encabezados quedan fijos, cada columna trae filtro, el estado va con su color y las acciones vencidas en rojo. Un vendedor exporta solo sus leads.

## Administracion (solo Administrador)

### Auditoria

Lista por dia de ingresos, solicitudes de acceso, cambios de contrasena, exportaciones, leads automaticos, fusiones, borrados y cambios de usuarios, con la hora, el usuario y el detalle. Se filtra por accion, usuario y fechas.

### Productos

Agregue, renombre, active o desactive lineas de negocio y productos. Una opcion desactivada deja de aparecer en el formulario sin afectar los leads que ya la usan. Solo se puede eliminar lo que ningun lead usa; al eliminar una linea se van tambien sus productos.

### Usuarios

- **Solicitudes de acceso:** aparecen arriba con la etiqueta **Solicitud pendiente**. Pulse **Aprobar** para que la persona pueda entrar como Vendedor, o **Rechazar** para descartarla; el correo queda libre para volver a solicitar.
- **Nuevo usuario:** crea la cuenta ya activa, con rol, departamento, WhatsApp y contrasena inicial.
- **Rol, departamento y WhatsApp:** se cambian en la misma fila. El WhatsApp son los 8 digitos despues del +506; dejelo vacio para quitarlo.
- **Restablecer contrasena (icono de la llave):** genera un enlace que usted copia o envia por WhatsApp. Generar otro anula el anterior. Usted no conoce la contrasena nueva: la elige la persona.
- **Desactivar:** corta el acceso de inmediato y conserva sus leads. Se puede volver a activar.
- **Eliminar (icono de la papelera):** no se puede deshacer. Sus leads quedan sin responsable para que los reparta, y la bitacora se conserva.

Nadie puede desactivarse, eliminarse ni quitarse el rol de administrador a si mismo.

**Aviso por WhatsApp al asignar:** esta pausado. Aunque el vendedor tenga su numero registrado, por ahora recibe el aviso solo en la campana.
