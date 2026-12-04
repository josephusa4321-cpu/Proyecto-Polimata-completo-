-- Polímata: árboles de conocimiento (hojas de ruta tipo roadmap.sh).
-- Un árbol tiene nodos en 3 niveles: 0 = sección (rótulo), 1 = tema (caja principal), 2 = subtema.

create table public.arboles (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  titulo      text not null,
  descripcion text,
  fuente      text,
  materia_id  uuid references public.materias (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index arboles_user_idx on public.arboles (user_id);
create index arboles_materia_idx on public.arboles (materia_id);

create table public.nodos (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  arbol_id    uuid not null references public.arboles (id) on delete cascade,
  padre_id    uuid references public.nodos (id) on delete cascade,
  nivel       smallint not null check (nivel between 0 and 2),
  titulo      text not null,
  descripcion text,
  orden       int not null default 0,
  estado      text not null default 'pendiente' check (estado in ('pendiente', 'aprendiendo', 'hecho', 'saltado')),
  recursos    jsonb not null default '[]'::jsonb,
  notas       text,
  actualizado timestamptz not null default now()
);
create index nodos_arbol_idx on public.nodos (arbol_id, orden);
create index nodos_padre_idx on public.nodos (padre_id);
create index nodos_user_idx on public.nodos (user_id);

do $$
declare t text;
begin
  foreach t in array array['arboles', 'nodos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "dueño gestiona sus filas" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
