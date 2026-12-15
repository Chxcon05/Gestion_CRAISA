# Guion de la demostracion (unos 15 minutos)

**Preparacion:** ejecute `npm run db:seed` para tener datos ficticios frescos (37 leads del ultimo mes, sin acciones vencidas y con avisos sin leer en la campana) y `npm run dev`. El seed **borra todo** lo que haya en la base configurada. Abra http://localhost:3000.

1. **Acceso por rol (1 min).** Muestre **Solicitar acceso**: solo correos de la empresa y con aprobacion de un administrador. Ingrese como `admin@craisa.test` y explique los dos roles (Administrador, que usa Mercadeo, y Vendedor).
2. **Inicio (2 min).** Muestre **Tu dia**, el embudo comercial y el tiempo de respuesta. Cambie el periodo a **7 dias** para ver la comparacion con el periodo anterior. Pulse *WhatsApp* en **Canal de origen** para pasar al listado filtrado.
3. **Busqueda y filtros (2 min).** Pulse **Ctrl+K** y busque una empresa. En el listado, pulse la pestana *Seguimiento*, ordene por **Prioridad** y copie la direccion para mostrar que los filtros se comparten. Pase a **Tablero** y a **Calendario**.
4. **Exportacion (1 min).** Vuelva a la tabla, pulse **Exportar a Excel** y abra el archivo: solo vienen las filas filtradas, con el encabezado que dice que filtros se usaron.
5. **Leads automaticos (1 min).** Abra la campana y luego un lead con la etiqueta *Automatico*: entro solo, sin responsable. Elija el responsable en su tarjeta y muestre que pasa a *Asignado*.
6. **Registro (2 min).** Pulse **Nuevo lead** e intente guardar vacio para mostrar la validacion. Complete los datos: canal *Feria*, linea *Maquinaria Agricola*, producto *Tractor CASE IH Farmall*, responsable *Carlos Mora* y una proxima accion. Si escribe el telefono de un lead existente, aparece el aviso de cliente repetido. Guarde.
7. **Seguimiento (2 min).** En el detalle, use **Actualizar estado** para pasar a *Contactado* con una nota. Agregue otra nota con una captura pegada (Ctrl+V). Pulse **Marcar como completada** en la proxima accion y muestre la bitacora. Senale las salidas *Cliente no respondio* y *No aplica*, que no cuentan como venta perdida.
8. **Administracion (2 min).** Recorra **Auditoria**, **Productos** y **Usuarios**. En Usuarios, genere un enlace para restablecer la contrasena de un vendedor.
9. **Vista del vendedor (1 min).** Cierre sesion e ingrese como `carlos.mora@craisa.test`. El lead recien creado aparece y la campana lo avisa; los de otros vendedores no se ven. No tiene acceso a Auditoria, Productos ni Usuarios.
10. **Cierre (1 min).** Repase las limitaciones y los siguientes pasos (`docs/pruebas-y-limitaciones.md`).

La captura desde correo, Facebook, Instagram, sitio web y WhatsApp necesita las credenciales de cada canal. Sin ellas, la demostracion usa los leads automaticos que trae el seed.
