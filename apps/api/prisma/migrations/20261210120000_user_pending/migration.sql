-- Las cuentas que ya existen quedan aprobadas: solo el registro publico crea usuarios pendientes.
ALTER TABLE "users" ADD COLUMN "pending" BOOLEAN NOT NULL DEFAULT false;
