import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { hoy } from "@/lib/fechas";
import { Titulo } from "@/components/ui";
import { Universo, type Avance, type EnlaceArboles, type NodoUniverso } from "@/components/Universo";
import { PlanEstudio } from "@/components/PlanEstudio";
import type { ArbolPlan } from "@/lib/plan";
import { crearUniverso } from "@/app/acciones";

export default async function Estudio() {
  const { supabase } = await requireUser();
  const [esqueletoQ, avanceQ, enlacesQ, repasoQ, fichasQ] = await Promise.all([
    supabase.from("nodos").select("id, padre_id, tipo, titulo, icono, color, orden, descripcion, plan_orden").in("tipo", ["raiz", "rama", "area", "arbol"]).eq("archivado", false),
    supabase.from("avance_arboles").select("arbol_id, total, hechos, aprendiendo, saltados"),
    supabase.from("conexiones_arboles").select("a, b, n"),
    supabase.from("nodos").select("id", { count: "exact", head: true }).not("ficha", "is", null).eq("archivado", false).lte("repaso_proximo", hoy()),
    supabase.from("nodos").select("id", { count: "exact", head: true }).not("ficha", "is", null).eq("archivado", false),
  ]);
  const porRepasar = repasoQ.count ?? 0;
  const fichas = fichasQ.count ?? 0;
  const esqueleto = (esqueletoQ.data ?? []) as (NodoUniverso & { plan_orden: number | null })[];
  const avance: Record<string, Avance> = Object.fromEntries((avanceQ.data ?? []).map((a) => [a.arbol_id, a]));
  const enlaces = (enlacesQ.data ?? []) as EnlaceArboles[];
  const hayUniverso = esqueleto.some((n) => n.tipo === "raiz");

  // Mi plan: la fila de árboles que la app estudia por ti, y los que están en pausa.
  const porId = new Map(esqueleto.map((n) => [n.id, n]));
  const ramaDe = (id: string): string => {
    for (let n = porId.get(id); n; n = n.padre_id ? porId.get(n.padre_id) : undefined) if (n.tipo === "rama") return n.titulo;
    return "Otros";
  };
  const pendientes = (id: string) => {
    const a = avance[id];
    return a ? Math.max(0, a.total - a.hechos - a.saltados - a.aprendiendo) : 0;
  };
  const arboles = esqueleto.filter((n) => n.tipo === "arbol");
  const fila: ArbolPlan[] = arboles.filter((a) => a.plan_orden != null).sort((a, b) => a.plan_orden! - b.plan_orden!)
    .map((a) => ({ id: a.id, titulo: a.titulo, icono: a.icono, orden: a.plan_orden!, pendientes: pendientes(a.id) }));
  const fuera = arboles.filter((a) => a.plan_orden == null && pendientes(a.id) > 0)
    .map((a) => ({ id: a.id, titulo: a.titulo, icono: a.icono, rama: ramaDe(a.id) }))
    .sort((a, b) => a.rama.localeCompare(b.rama, "es") || a.titulo.localeCompare(b.titulo, "es"));

  return (
    <main className="entrada space-y-6">
      <Titulo kicker="Estudio" accion={
        <div className="flex flex-wrap gap-2">
          {hayUniverso && (
            <>
              <Link href="/estudio/repasar" className={porRepasar ? "boton latido" : "boton-fantasma"}>🧠 Repasar hoy · {porRepasar}</Link>
              <Link href="/estudio/bitacora" className="boton-fantasma">📒 Mi bitácora · {fichas}</Link>
            </>
          )}
          <Link href="/estudio/arbol/nuevo" className="boton-fantasma">＋ Nuevo árbol</Link>
        </div>
      }>Mi universo</Titulo>
      {hayUniverso ? (
        <>
          <PlanEstudio fila={fila} fuera={fuera} />
          <Universo nodos={esqueleto} avance={avance} enlaces={enlaces} />
        </>
      ) : (
        <form action={crearUniverso} className="tarjeta mx-auto max-w-xl text-center">
          <p className="text-4xl">🌌</p>
          <p className="display mt-2 text-xl text-texto">Todavía no has creado tu universo</p>
          <p className="mt-1 text-sm text-suave">Se crean las ramas Pensamiento, Conocimiento y Oficio para colgar tus árboles.</p>
          <button className="boton mt-4">Crear mi universo</button>
        </form>
      )}
    </main>
  );
}
