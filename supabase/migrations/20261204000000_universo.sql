-- Polímata: «Mi universo» de conocimiento.
-- Un solo árbol de nodos con profundidad libre:
--   raiz → rama → (area) → arbol → seccion → tema → tema…   (+ «reto» para proyectos y boss fights)
-- y conexiones entre cualquier par de nodos (requisitos y relaciones entre áreas).
-- Reemplaza las tablas «arboles» y «nodos» de 20261203000000 (sin datos del usuario todavía).

drop table if exists public.nodos cascade;
drop table if exists public.arboles cascade;

create table public.nodos (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  padre_id    uuid references public.nodos (id) on delete cascade,
  arbol_id    uuid references public.nodos (id) on delete cascade, -- el nodo «arbol» al que pertenece (él mismo si es un árbol)
  tipo        text not null check (tipo in ('raiz', 'rama', 'area', 'arbol', 'seccion', 'tema', 'reto')),
  titulo      text not null,
  descripcion text,
  codigo      text,
  icono       text,
  color       text,
  fuente      text,
  orden       int not null default 0,
  estado      text not null default 'pendiente' check (estado in ('pendiente', 'aprendiendo', 'hecho', 'saltado')),
  recursos    jsonb not null default '[]'::jsonb,
  notas       text,
  meta        jsonb not null default '{}'::jsonb,
  actualizado timestamptz not null default now(),
  created_at  timestamptz not null default now()
);
create index nodos_user_idx on public.nodos (user_id);
create index nodos_padre_idx on public.nodos (padre_id);
create index nodos_arbol_idx on public.nodos (arbol_id, orden);

create table public.conexiones (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  desde_id   uuid not null references public.nodos (id) on delete cascade,
  hacia_id   uuid not null references public.nodos (id) on delete cascade,
  tipo       text not null default 'relacion' check (tipo in ('prerequisito', 'relacion')),
  fuerza     text check (fuerza in ('critico', 'alto', 'medio')),
  nota       text,
  created_at timestamptz not null default now(),
  unique (desde_id, hacia_id, tipo),
  check (desde_id <> hacia_id)
);
create index conexiones_user_idx on public.conexiones (user_id);
create index conexiones_desde_idx on public.conexiones (desde_id);
create index conexiones_hacia_idx on public.conexiones (hacia_id);

do $$
declare t text;
begin
  foreach t in array array['nodos', 'conexiones'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "dueño gestiona sus filas" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- Conexiones con el árbol de cada extremo (para pedir las de un árbol con un solo filtro).
-- security_invoker: la vista respeta el RLS de quien consulta.
create view public.conexiones_detalle with (security_invoker = true) as
select c.id, c.desde_id, c.hacia_id, c.tipo, c.fuerza, c.nota,
       d.arbol_id as desde_arbol_id, d.titulo as desde_titulo,
       h.arbol_id as hacia_arbol_id, h.titulo as hacia_titulo
from public.conexiones c
join public.nodos d on d.id = c.desde_id
join public.nodos h on h.id = c.hacia_id;

-- Avance por árbol sin traer todos los nodos.
create view public.avance_arboles with (security_invoker = true) as
select arbol_id,
       count(*) filter (where tipo in ('tema', 'reto')) as total,
       count(*) filter (where tipo in ('tema', 'reto') and estado = 'hecho') as hechos,
       count(*) filter (where tipo in ('tema', 'reto') and estado = 'aprendiendo') as aprendiendo,
       count(*) filter (where tipo in ('tema', 'reto') and estado = 'saltado') as saltados
from public.nodos
where arbol_id is not null
group by arbol_id;

revoke all on public.conexiones_detalle, public.avance_arboles from anon;
grant select on public.conexiones_detalle, public.avance_arboles to authenticated;
