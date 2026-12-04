-- Conexiones agrupadas por par de árboles, para dibujar el universo sin traer miles de filas.
create view public.conexiones_arboles with (security_invoker = true) as
select least(d.arbol_id, h.arbol_id) as a,
       greatest(d.arbol_id, h.arbol_id) as b,
       count(*)::int as n
from public.conexiones c
join public.nodos d on d.id = c.desde_id
join public.nodos h on h.id = c.hacia_id
where d.arbol_id is not null and h.arbol_id is not null and d.arbol_id <> h.arbol_id
group by 1, 2;

revoke all on public.conexiones_arboles from anon;
grant select on public.conexiones_arboles to authenticated;
