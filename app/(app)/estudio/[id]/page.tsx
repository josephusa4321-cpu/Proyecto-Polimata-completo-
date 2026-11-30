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
    <main className="entrada mx-auto max-w-3xl space-y-5">
      <Link href={`/estudio?m=${l.materia_id}`} className="boton-fantasma">← {l.materia.nombre}</Link>

      <LeccionCard l={l} detalle={false} />

      {l.debe_quedar_claro && (
        <section className="tarjeta">
          <p className="kicker mb-2">Debe quedarte claro</p>
          <p className="text-[15px] leading-relaxed text-texto/90">{l.debe_quedar_claro}</p>
        </section>
      )}

      {l.estado !== "pendiente" && (
        <section className="tarjeta space-y-4">
          <p className="kicker">Tu registro</p>
          <dl className="grid grid-cols-3 gap-3">
            <div><dt className="text-[10px] uppercase tracking-[0.14em] text-tenue">Puntaje</dt><dd className={`cifra text-2xl ${(l.puntaje ?? 0) >= 5 ? "text-menta" : "text-oro"}`}>{l.puntaje ?? "—"}<span className="text-sm text-tenue">/6</span></dd></div>
            <div><dt className="text-[10px] uppercase tracking-[0.14em] text-tenue">Hecha</dt><dd className="cifra text-sm text-texto">{l.fecha_hecha ? fechaCorta(l.fecha_hecha) : "—"}</dd></div>
            <div><dt className="text-[10px] uppercase tracking-[0.14em] text-tenue">Próximo repaso</dt><dd className="cifra text-sm text-oro">{l.proximo ? fechaCorta(l.proximo) : "—"}</dd></div>
          </dl>
          {l.registro && <pre className="cifra max-h-72 overflow-auto whitespace-pre-wrap rounded-2xl bg-tinta/60 p-4 text-xs leading-relaxed text-suave">{l.registro}</pre>}
          <form action={reiniciarLeccion}>
            <input type="hidden" name="id" value={l.id} />
            <button className="text-xs text-tenue hover:text-coral">Volver a pendiente</button>
          </form>
        </section>
      )}
    </main>
  );
}
