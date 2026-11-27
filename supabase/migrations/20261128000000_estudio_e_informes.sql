-- Polímata v1: roadmap de estudio (lecciones), presupuestos y tipos nuevos de movimiento.

-- Movimientos: además de ingreso y gasto, transferencias (por aclarar) y reversos (devoluciones).
alter table public.movimientos drop constraint if exists movimientos_tipo_check;
alter table public.movimientos
  add constraint movimientos_tipo_check check (tipo in ('ingreso', 'gasto', 'transferencia', 'reverso'));

-- Materias: orden, ícono y categoría (sociales / naturales / pensamiento).
alter table public.materias
  add column if not exists orden int not null default 0,
  add column if not exists icono text,
  add column if not exists categoria text;

-- ============ LECCIONES (el roadmap) ============
create table public.lecciones (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  materia_id        uuid not null references public.materias (id) on delete cascade,
  numero            int not null,
  fase              text not null default 'mapa' check (fase in ('mapa', 'temporada')),
  tipo              text not null default 'nucleo' check (tipo in ('kit', 'nucleo', 'combo', 'jefe')),
  titulo            text not null,
  sabias_que        text,
  debe_quedar_claro text,
  fecha_programada  date,
  estado            text not null default 'pendiente' check (estado in ('pendiente', 'hecha', 'repasar')),
  puntaje           smallint check (puntaje between 0 and 6),
  fecha_hecha       date,
  repasos           int not null default 0,
  ultimo_repaso     date,
  registro          text,
  created_at        timestamptz not null default now()
);
create index lecciones_user_fecha_idx on public.lecciones (user_id, fecha_programada);
create index lecciones_materia_idx on public.lecciones (materia_id);

-- ============ PRESUPUESTOS (uno por mes) ============
create table public.presupuestos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mes        text not null check (mes ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  monto      numeric(14, 2) not null check (monto >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, mes)
);

-- ============ SEGURIDAD (RLS) ============
do $$
declare t text;
begin
  foreach t in array array['lecciones', 'presupuestos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "dueño gestiona sus filas" on public.%I for all to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
