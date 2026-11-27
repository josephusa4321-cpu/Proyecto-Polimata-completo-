-- Polímata: esquema inicial (finanzas, hábitos, estudio)
-- Cada fila pertenece a un usuario (user_id) y RLS impide ver datos ajenos.

-- ============ FINANZAS ============
create table public.movimientos (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tipo         text not null check (tipo in ('ingreso', 'gasto')),
  concepto     text not null,                 -- "Fuente / Razón" del Excel
  monto        numeric(14, 2) not null check (monto > 0),
  fecha        date not null default current_date,
  categoria    text not null default 'Otros',
  subcategoria text,
  comentario   text,
  created_at   timestamptz not null default now()
);
create index movimientos_user_fecha_idx on public.movimientos (user_id, fecha desc);

-- ============ HÁBITOS ============
create table public.habitos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre     text not null,
  categoria  text not null default 'Personal',
  activo     boolean not null default true,
  orden      int not null default 0,
  created_at timestamptz not null default now()
);
create index habitos_user_idx on public.habitos (user_id);

create table public.registros_habito (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habito_id  uuid not null references public.habitos (id) on delete cascade,
  fecha      date not null,
  created_at timestamptz not null default now(),
  unique (habito_id, fecha)
);
create index registros_habito_user_fecha_idx on public.registros_habito (user_id, fecha);

-- ============ ESTUDIO ============
create table public.materias (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre     text not null,
  activa     boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, nombre)
);

create table public.sesiones_estudio (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  materia_id     uuid not null references public.materias (id) on delete restrict,
  fecha          date not null default current_date,
  tipo           text not null default 'Práctica'
                 check (tipo in ('Curso', 'Clase', 'Lectura', 'Video', 'Práctica', 'Repaso', 'Proyecto')),
  tema           text,
  minutos        int not null check (minutos > 0 and minutos <= 1440),
  enfoque        smallint check (enfoque between 1 and 5),
  aprendi        text,
  siguiente_paso text,
  created_at     timestamptz not null default now()
);
create index sesiones_estudio_user_fecha_idx on public.sesiones_estudio (user_id, fecha desc);
create index sesiones_estudio_materia_idx on public.sesiones_estudio (materia_id);
create index registros_habito_habito_idx on public.registros_habito (habito_id);

-- ============ SEGURIDAD (RLS) ============
-- Un único bloque de políticas por tabla: el dueño puede todo sobre sus filas, nadie más ve nada.
do $$
declare t text;
begin
  foreach t in array array['movimientos', 'habitos', 'registros_habito', 'materias', 'sesiones_estudio'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "dueño gestiona sus filas" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
