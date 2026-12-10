-- Nullable: los usuarios que ya existen no lo eligieron y el admin no necesita uno.
CREATE TYPE "Department" AS ENUM ('AGRICOLA', 'AGRICULTURA_PRECISION', 'CONSTRUCCION', 'MOVIMIENTO_CARGA');

ALTER TABLE "users" ADD COLUMN "department" "Department";
