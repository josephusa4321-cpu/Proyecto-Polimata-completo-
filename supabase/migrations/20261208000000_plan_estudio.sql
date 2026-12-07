-- Polímata: plan de estudio fijo.
-- Los árboles con `plan_orden` forman una fila: los 3 primeros sin terminar están activos
-- y la app elige cada día el tema; los demás esperan su turno. Vacío: el árbol está en pausa.
alter table public.nodos add column plan_orden smallint;
