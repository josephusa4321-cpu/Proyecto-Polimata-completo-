-- Pareto: los temas que salen de un árbol se ARCHIVAN (no se borran). No se ven ni cuentan, pero se pueden recuperar.
alter table public.nodos add column archivado boolean not null default false;
create index nodos_vivos_idx on public.nodos (arbol_id, orden) where not archivado;

create or replace view public.avance_arboles with (security_invoker = true) as
select arbol_id,
       count(*) filter (where tipo in ('tema', 'reto')) as total,
       count(*) filter (where tipo in ('tema', 'reto') and estado = 'hecho') as hechos,
       count(*) filter (where tipo in ('tema', 'reto') and estado = 'aprendiendo') as aprendiendo,
       count(*) filter (where tipo in ('tema', 'reto') and estado = 'saltado') as saltados
from public.nodos
where arbol_id is not null and not archivado
group by arbol_id;

create or replace view public.conexiones_detalle with (security_invoker = true) as
select c.id, c.desde_id, c.hacia_id, c.tipo, c.fuerza, c.nota,
       d.arbol_id as desde_arbol_id, d.titulo as desde_titulo,
       h.arbol_id as hacia_arbol_id, h.titulo as hacia_titulo
from public.conexiones c
join public.nodos d on d.id = c.desde_id and not d.archivado
join public.nodos h on h.id = c.hacia_id and not h.archivado;

create or replace view public.conexiones_arboles with (security_invoker = true) as
select least(d.arbol_id, h.arbol_id) as a,
       greatest(d.arbol_id, h.arbol_id) as b,
       count(*)::int as n
from public.conexiones c
join public.nodos d on d.id = c.desde_id and not d.archivado
join public.nodos h on h.id = c.hacia_id and not h.archivado
where d.arbol_id is not null and h.arbol_id is not null and d.arbol_id <> h.arbol_id
group by 1, 2;
