-- Para el cliente que no contesto los intentos de contacto: se cierra sin contar como perdido.
-- AFTER 'PERDIDO' deja el orden del enum igual al del schema (y al de los listados que ordenan por estado).
ALTER TYPE "LeadStatus" ADD VALUE 'NO_RESPONDIO' AFTER 'PERDIDO';
