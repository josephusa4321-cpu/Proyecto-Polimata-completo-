import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/supabase/server";
import { cargarEstudio } from "@/lib/estudio";
import { fechaCorta } from "@/lib/fechas";
import { LeccionCard } from "@/components/LeccionCard";
import { reiniciarLeccion } from "@/app/acciones";

export default async function Leccion(props: PageProps<"/estudio/[id]">) {
  const { id } = await props.params;
  const { supabase } = await requireUser();
  const { lecciones } = await cargarEstudio(supabase);
  const l = lecciones.find((x) => x.id === id);
  if (!l) notFound();

  return (
    <main className="space-y-4">
      <Link href={`/estudio?m=${l.materia_id}`} className="text-sm text-marca">← {l.materia.nombre}</Link>

      <LeccionCard l={l} detalle={false} />

      {l.debe_quedar_claro && (
        <section className="tarjeta">
          <h2 className="mb-1 font-semibold">🎯 Debe quedarte claro</h2>
          <p className="text-sm text-zinc-700">{l.debe_quedar_claro}</p>
        </section>
      )}

      {l.estado !== "pendiente" && (
        <section className="tarjeta space-y-2 text-sm">
          <h2 className="font-semibold">📒 Tu registro</h2>
          <p>
            Puntaje: <b>{l.puntaje ?? "—"}/6</b> · Hecha: {l.fecha_hecha ? fechaCorta(l.fecha_hecha) : "—"} · Repasos: {l.repasos}
            {l.proximo ? <> · Próximo repaso: <b>{fechaCorta(l.proximo)}</b></> : null}
          </p>
          {l.registro && <pre className="whitespace-pre-wrap rounded-xl bg-zinc-50 p-3 font-sans text-zinc-700">{l.registro}</pre>}
          <form action={reiniciarLeccion}>
            <input type="hidden" name="id" value={l.id} />
            <button className="text-xs text-zinc-400 hover:text-red-600">Volver a pendiente</button>
          </form>
        </section>
      )}
    </main>
  );
}
