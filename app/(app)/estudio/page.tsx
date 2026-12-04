import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { Titulo } from "@/components/ui";
import { Universo, type Avance, type EnlaceArboles, type NodoUniverso } from "@/components/Universo";
import { crearUniverso } from "@/app/acciones";

export default async function Estudio() {
  const { supabase } = await requireUser();
  const [esqueletoQ, avanceQ, enlacesQ] = await Promise.all([
    supabase.from("nodos").select("id, padre_id, tipo, titulo, icono, color, orden, descripcion").in("tipo", ["raiz", "rama", "area", "arbol"]).eq("archivado", false),
    supabase.from("avance_arboles").select("arbol_id, total, hechos, aprendiendo, saltados"),
    supabase.from("conexiones_arboles").select("a, b, n"),
  ]);
  const esqueleto = (esqueletoQ.data ?? []) as NodoUniverso[];
  const avance: Record<string, Avance> = Object.fromEntries((avanceQ.data ?? []).map((a) => [a.arbol_id, a]));
  const enlaces = (enlacesQ.data ?? []) as EnlaceArboles[];
  const hayUniverso = esqueleto.some((n) => n.tipo === "raiz");

  return (
    <main className="entrada space-y-6">
      <Titulo kicker="Estudio" accion={<Link href="/estudio/arbol/nuevo" className="boton-fantasma">＋ Nuevo árbol</Link>}>Mi universo</Titulo>
      {hayUniverso ? (
        <Universo nodos={esqueleto} avance={avance} enlaces={enlaces} />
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
