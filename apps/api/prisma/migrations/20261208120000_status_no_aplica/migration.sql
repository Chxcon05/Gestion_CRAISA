-- Para quien escribe sin ser cliente (empleados, proveedores): se cierra sin contar como perdido.
ALTER TYPE "LeadStatus" ADD VALUE 'NO_APLICA';
