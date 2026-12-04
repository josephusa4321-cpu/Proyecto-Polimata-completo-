import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { traerTodo } from "@/lib/paginar";
import { COLUMNAS_CONEXION, COLUMNAS_NODO, type Conexion, type Nodo } from "@/lib/universo";
import { ArbolVista, type NodoLigero } from "@/components/ArbolVista";
import { NuevoArbol } from "@/components/NuevoArbol";
import { borrarArbol } from "@/app/acciones";

export default async function PaginaArbol(props: PageProps<"/estudio/arbol/[id]">) {
  const { id } = await props.params;
  const { n } = await props.searchParams;
  const { supabase } = await requireUser();
  const [{ data: arbol }, { data: esqueleto }] = await Promise.all([
    supabase.from("nodos").select(COLUMNAS_NODO).eq("id", id).eq("tipo", "arbol").maybeSingle(),
    supabase.from("nodos").select("id, padre_id, tipo, titulo, icono").in("tipo", ["raiz", "rama", "area", "arbol"]).eq("archivado", false),
  ]);
  if (!arbol) notFound();

  const [nodos, conexiones] = await Promise.all([
    traerTodo<NodoLigero>((a, b) => supabase.from("nodos").select("id, padre_id, tipo, titulo, codigo, orden, estado, icono").eq("arbol_id", id).eq("archivado", false).order("orden").order("id").range(a, b)),
    traerTodo<Conexion>((a, b) => supabase.from("conexiones_detalle").select(COLUMNAS_CONEXION).or(`desde_arbol_id.eq.${id},hacia_arbol_id.eq.${id}`).order("id").range(a, b)),
  ]);

  // Camino desde la raíz del universo hasta este árbol.
  const mapa = new Map((esqueleto ?? []).map((x) => [x.id, x]));
  const ruta: { id: string; titulo: string; icono: string | null }[] = [];
  for (let x = mapa.get(id); x; x = x.padre_id ? mapa.get(x.padre_id) : undefined) ruta.unshift({ id: x.id, titulo: x.titulo, icono: x.icono });
  const arboles = Object.fromEntries((esqueleto ?? []).filter((x) => x.tipo === "arbol").map((x) => [x.id, { titulo: x.titulo, icono: x.icono }]));
  const vacio = nodos.length <= 1;

  return (
    <main className="entrada space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link href="/estudio" className="boton-fantasma">← Mi universo</Link>
        <form action={borrarArbol}>
          <input type="hidden" name="id" value={arbol.id} />
          <button className="text-xs text-tenue hover:text-coral">Borrar árbol</button>
        </form>
      </div>
      {vacio ? (
        <div className="mx-auto max-w-3xl space-y-4">
          <div className="tarjeta">
            <p className="kicker">Semilla</p>
            <h1 className="display mt-1 text-3xl text-texto">{arbol.icono} {arbol.titulo}</h1>
            <p className="mt-2 text-sm text-suave">Este árbol todavía no tiene ramas. Pásale una hoja de ruta y crece.</p>
          </div>
          <NuevoArbol modo="poblar" arbolId={arbol.id} />
        </div>
      ) : (
        <ArbolVista arbol={arbol as Nodo} nodos={nodos} conexiones={conexiones} ruta={ruta} arboles={arboles} inicial={typeof n === "string" ? n : null} />
      )}
    </main>
  );
}
