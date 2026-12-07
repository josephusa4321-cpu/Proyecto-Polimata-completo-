import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { comoFicha, diagramaDe } from "@/lib/bitacora";
import { Titulo } from "@/components/ui";
import { DiagramaCiego } from "@/components/DiagramaCiego";

/** Practicar el diagrama de un tema con las cajas tapadas, sin esperar a que toque el repaso. */
export default async function PaginaCiegas(props: PageProps<"/estudio/ciegas/[id]">) {
  const { id } = await props.params;
  const { supabase } = await requireUser();
  const { data: tema } = await supabase.from("nodos").select("id, titulo, arbol_id, ficha").eq("id", id).maybeSingle();
  if (!tema) notFound();
  const codigo = diagramaDe(comoFicha(tema.ficha));
  const volver = tema.arbol_id ? `/estudio/arbol/${tema.arbol_id}?n=${tema.id}` : "/estudio";

  return (
    <main className="entrada mx-auto max-w-2xl">
      <Titulo kicker="🧩 Diagrama a ciegas" accion={<Link href={volver} className="boton-fantasma">Ver la ficha</Link>}>
        {tema.titulo}
      </Titulo>
      {codigo ? (
        <div className="space-y-3">
          <DiagramaCiego codigo={codigo}
            siVacio={<p className="tarjeta text-sm text-suave">Este diagrama no tiene cajas que se puedan tapar. Ábrelo en la ficha para verlo completo.</p>} />
          <p className="text-center text-xs text-tenue">Esto es práctica: no cambia la fecha de tu próximo repaso.</p>
        </div>
      ) : (
        <div className="tarjeta space-y-3 text-sm text-suave">
          <p>Este tema todavía no tiene diagrama.</p>
          <p>Abre la ficha, toca «Copiar prompt», pídele a tu IA que la rehaga y pégala con «Pegar otra versión». La nueva traerá su diagrama.</p>
          <Link href={volver} className="boton">Abrir la ficha</Link>
        </div>
      )}
    </main>
  );
}
