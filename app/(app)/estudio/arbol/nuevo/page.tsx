import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { NuevoArbol } from "@/components/NuevoArbol";

export default async function PaginaNuevoArbol() {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("nodos").select("id, padre_id, tipo, titulo, icono, orden").in("tipo", ["rama", "area"]).eq("archivado", false).order("orden");
  const ramas = (data ?? []).filter((x) => x.tipo === "rama");
  const opciones = ramas.flatMap((r) => [
    { id: r.id, titulo: `${r.icono ?? ""} ${r.titulo}`.trim() },
    ...(data ?? []).filter((a) => a.padre_id === r.id).map((a) => ({ id: a.id, titulo: `    ↳ ${a.icono ?? ""} ${a.titulo}` })),
  ]);
  return (
    <main className="entrada mx-auto max-w-3xl space-y-5">
      <Link href="/estudio" className="boton-fantasma">← Mi universo</Link>
      <div>
        <p className="kicker">Árbol de conocimiento</p>
        <h1 className="display mt-1 text-3xl text-texto sm:text-4xl">Crea un árbol nuevo</h1>
        <p className="mt-2 text-sm text-suave">De cualquier hoja de ruta: roadmap.sh, el temario de un curso, un libro o una lista tuya.</p>
      </div>
      {opciones.length ? <NuevoArbol modo="crear" ramas={opciones} /> : <p className="tarjeta text-sm text-suave">Primero crea tu universo en Estudio.</p>}
    </main>
  );
}
