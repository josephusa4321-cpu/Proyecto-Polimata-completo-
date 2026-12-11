import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { hoy } from "@/lib/fechas";
import { comoBanco, comoExamen, comoFicha } from "@/lib/bitacora";
import { Titulo } from "@/components/ui";
import { SesionRepaso, type ItemRepaso } from "@/components/SesionRepaso";
import { REPASOS_DIA, repasosDeHoy } from "@/lib/plan";

export default async function PaginaRepasar({ searchParams }: PageProps<"/estudio/repasar">) {
  const { supabase } = await requireUser();
  const dia = hoy();
  // «mas» pide otra tanda después del tope del día (mejor pocos y bien que una lista que asusta).
  const tanda = Math.max(0, Math.round(Number((await searchParams).mas)) || 0);
  const [{ data: repasados }, { count: vencidos }] = await Promise.all([
    supabase.from("repasos").select("nodo_id").gte("created_at", `${dia}T00:00:00-05:00`).limit(500),
    supabase.from("nodos").select("id", { count: "exact", head: true }).not("ficha", "is", null).eq("archivado", false).lte("repaso_proximo", dia),
  ]);
  const hechosHoy = new Set((repasados ?? []).map((r) => r.nodo_id)).size;
  const POR_SESION = tanda ? REPASOS_DIA : repasosDeHoy(vencidos ?? 0, hechosHoy).hoy;
  const enEspera = Math.max(0, (vencidos ?? 0) - POR_SESION);
  const [{ data: temas }, { data: siguiente }] = await Promise.all([
    supabase.from("nodos").select("id, titulo, arbol_id, ficha, examen, banco, repaso_nivel")
      .not("ficha", "is", null).eq("archivado", false).lte("repaso_proximo", dia)
      .order("repaso_proximo").order("orden").limit(Math.max(1, POR_SESION)),
    supabase.from("nodos").select("repaso_proximo")
      .not("ficha", "is", null).eq("archivado", false).gt("repaso_proximo", dia)
      .order("repaso_proximo").limit(1),
  ]);

  const lista = POR_SESION ? temas ?? [] : [];
  let items: ItemRepaso[] = [];
  if (lista.length) {
    const ids = lista.map((t) => t.id as string);
    const arbolIds = [...new Set(lista.map((t) => t.arbol_id as string | null).filter((x): x is string => !!x))];
    const [{ data: previos }, { data: arboles }] = await Promise.all([
      supabase.from("repasos").select("nodo_id, respuesta").in("nodo_id", ids).eq("tipo", "recordar")
        .order("created_at", { ascending: false }).limit(ids.length * 10),
      supabase.from("nodos").select("id, titulo, icono").in("id", arbolIds),
    ]);
    // Lo último que escribiste en cada tema (si esa vez no escribiste nada, no hay «vez pasada»).
    const anterior = new Map<string, string>();
    for (const r of previos ?? []) if (!anterior.has(r.nodo_id)) anterior.set(r.nodo_id, r.respuesta ?? "");
    const arbol = new Map((arboles ?? []).map((a) => [a.id as string, `${a.icono ?? "🌱"} ${a.titulo}`]));
    items = lista.flatMap((t) => {
      const ficha = comoFicha(t.ficha);
      if (!ficha) return [];
      return [{
        id: t.id,
        titulo: t.titulo,
        arbolId: t.arbol_id,
        arbol: t.arbol_id ? arbol.get(t.arbol_id) ?? null : null,
        ficha,
        examen: comoExamen(t.examen),
        banco: comoBanco(t.banco),
        nivel: Number(t.repaso_nivel) || 0,
        anterior: anterior.get(t.id) || null,
      }];
    });
  }

  return (
    <main className="entrada mx-auto max-w-2xl">
      <Titulo kicker="Repaso espaciado" accion={<Link href="/estudio/bitacora" className="boton-fantasma">📒 Mi bitácora</Link>}>
        Repasar hoy
      </Titulo>
      <SesionRepaso key={tanda} items={items} proximo={(siguiente ?? [])[0]?.repaso_proximo ?? null} enEspera={enEspera} tanda={tanda} />
    </main>
  );
}
