-- Polímata: bitácora de estudio.
-- Cada tema guarda lo que aprendiste (la ficha que te dio la IA), su examen y su agenda de repaso.
-- El historial de cada repaso y examen queda en «repasos».

alter table public.nodos
  add column ficha          jsonb,        -- {trata, concepto, ancla, recordar[], pregunta, hechos[], fuentes[]}
  add column examen         jsonb,        -- {preguntas[], pendientes[], intentos, creado}
  add column ficha_en       timestamptz,  -- cuándo se guardó la ficha
  add column repaso_nivel   smallint not null default 0 check (repaso_nivel between 0 and 4), -- 1, 3, 7, 21 o 60 días
  add column repaso_proximo date,         -- vacío: el tema no tiene repasos agendados
  add column repaso_ultimo  timestamptz;

create index nodos_repaso_idx on public.nodos (user_id, repaso_proximo) where repaso_proximo is not null and not archivado;
create index nodos_ficha_idx on public.nodos (user_id, ficha_en desc) where ficha is not null and not archivado;

create table public.repasos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nodo_id    uuid not null references public.nodos (id) on delete cascade,
  tipo       text not null check (tipo in ('recordar', 'examen')),
  nota       text not null check (nota in ('otra', 'dificil', 'bien', 'facil')),
  respuesta  text,          -- lo que escribiste sin mirar la ficha
  puntaje    numeric(4, 1), -- examen: puntos (las abiertas «a medias» valen medio)
  total      smallint,      -- examen: número de preguntas
  falsas     smallint,      -- examen: falsas seguridades (fallaste estando seguro)
  detalle    jsonb,         -- respuesta a cada pregunta
  created_at timestamptz not null default now()
);
create index repasos_nodo_idx on public.repasos (nodo_id, created_at desc);
create index repasos_user_idx on public.repasos (user_id, created_at desc);

alter table public.repasos enable row level security;
create policy "dueño gestiona sus filas" on public.repasos for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
revoke all on public.repasos from anon;
grant select, insert, update, delete on public.repasos to authenticated;
