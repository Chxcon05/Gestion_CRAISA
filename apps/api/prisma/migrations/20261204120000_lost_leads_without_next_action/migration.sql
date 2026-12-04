-- Un lead perdido ya no lleva proxima accion; se limpian los que la arrastraban de antes de la regla.
UPDATE "leads" SET "nextAction" = NULL, "nextActionAt" = NULL
WHERE "status" = 'PERDIDO' AND ("nextAction" IS NOT NULL OR "nextActionAt" IS NOT NULL);
