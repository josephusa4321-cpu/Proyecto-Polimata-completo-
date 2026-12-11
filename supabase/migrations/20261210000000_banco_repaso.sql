-- Banco de preguntas de repaso: cada repaso toma 3 que no hayas visto.
-- Forma: { preguntas: Pregunta[], vistas: number[], creado: string }
alter table public.nodos add column if not exists banco jsonb;

-- El repaso con preguntas del banco se guarda con su propio tipo.
alter table public.repasos drop constraint if exists repasos_tipo_check;
alter table public.repasos add constraint repasos_tipo_check
  check (tipo = any (array['recordar'::text, 'examen'::text, 'banco'::text]));
