-- Saldos por cuenta: dónde está la plata (Nequi, Nu, ARQ…) y cuánto hay hoy.
--
-- Cada cuenta arranca con un saldo de partida en un momento (corte). Desde ahí,
-- cada movimiento de esa cuenta lo sube o lo baja. Lo anterior al corte ya está
-- dentro del saldo de partida y no se vuelve a contar.
-- «Cuadrar» = escribir el saldo real: se guarda la diferencia y el corte pasa a ese momento.

create table public.cuentas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nombre text not null check (length(btrim(nombre)) between 1 and 40),
  tipo text not null default 'banco' check (tipo in ('banco', 'tarjeta', 'plataforma', 'efectivo')),
  moneda text not null default 'COP' check (moneda in ('COP', 'USD')),
  saldo_inicial numeric(14, 2) not null default 0,
  corte timestamptz not null default now(),
  orden smallint not null default 0,
  archivada boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, nombre)
);

create table public.cuadres (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  cuenta_id uuid not null references public.cuentas (id) on delete cascade,
  -- Lo que decía la app justo antes de cuadrar (null en el saldo de partida).
  saldo_app numeric(14, 2),
  saldo_real numeric(14, 2) not null,
  created_at timestamptz not null default now()
);
create index cuadres_cuenta_idx on public.cuadres (cuenta_id, created_at desc);

-- Movimientos: de qué cuenta sale o entra, a cuál va (transferencias) y el monto en dólares.
-- `monto` sigue siendo pesos (los informes no cambian). `monto_original` es el lado en
-- dólares cuando el movimiento toca una cuenta en USD.
alter table public.movimientos
  add column cuenta_id uuid references public.cuentas (id) on delete set null,
  add column destino_id uuid references public.cuentas (id) on delete set null,
  add column monto_original numeric(14, 2) check (monto_original is null or monto_original > 0),
  add constraint movimientos_destino_check check (
    destino_id is null or (tipo = 'transferencia' and destino_id is distinct from cuenta_id)
  );
create index movimientos_cuenta_idx on public.movimientos (cuenta_id, fecha) where cuenta_id is not null;
create index movimientos_destino_idx on public.movimientos (destino_id, fecha) where destino_id is not null;

-- Las cuentas deben ser tuyas, y una cuenta en dólares necesita el monto en dólares.
-- Corre con los permisos de quien escribe: RLS solo deja ver sus propias cuentas.
create function public.validar_cuentas_movimiento()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  m_origen text;
  m_destino text;
begin
  if new.cuenta_id is not null then
    select moneda into m_origen from public.cuentas where id = new.cuenta_id;
    if m_origen is null then raise exception 'Cuenta no válida'; end if;
  end if;
  if new.destino_id is not null then
    if new.cuenta_id is null then raise exception 'Una transferencia necesita la cuenta de origen'; end if;
    select moneda into m_destino from public.cuentas where id = new.destino_id;
    if m_destino is null then raise exception 'Cuenta de destino no válida'; end if;
  end if;
  if (m_origen = 'USD' or m_destino = 'USD') and new.monto_original is null then
    raise exception 'Falta el monto en dólares';
  end if;
  return new;
end;
$$;

create trigger movimientos_validar_cuentas
  before insert or update of cuenta_id, destino_id, monto_original, tipo on public.movimientos
  for each row execute function public.validar_cuentas_movimiento();

-- Saldo de cada cuenta: saldo de partida + lo que pasó después del corte.
create view public.saldos_cuentas with (security_invoker = true) as
select
  c.id, c.nombre, c.tipo, c.moneda, c.orden, c.saldo_inicial, c.corte,
  c.saldo_inicial + coalesce(sum(e.efecto), 0) as saldo,
  count(e.efecto) as movimientos
from public.cuentas c
left join lateral (
  select
    (case
       when m.cuenta_id = c.id and m.tipo in ('gasto', 'transferencia') then -1
       else 1
     end)
    * (case when c.moneda = 'COP' then m.monto else m.monto_original end) as efecto
  from public.movimientos m
  where (m.cuenta_id = c.id or m.destino_id = c.id)
    and (
      m.fecha > (c.corte at time zone 'America/Bogota')::date
      or (m.fecha = (c.corte at time zone 'America/Bogota')::date and m.created_at > c.corte)
    )
) e on true
where not c.archivada
group by c.id;

-- Seguridad: cada quien ve y cambia solo lo suyo.
alter table public.cuentas enable row level security;
alter table public.cuadres enable row level security;
create policy "dueño gestiona sus filas" on public.cuentas for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "dueño gestiona sus filas" on public.cuadres for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.cuentas, public.cuadres, public.saldos_cuentas from anon;
grant select, insert, update, delete on public.cuentas, public.cuadres to authenticated;
grant select on public.saldos_cuentas to authenticated;
revoke execute on function public.validar_cuentas_movimiento() from public, anon, authenticated;
