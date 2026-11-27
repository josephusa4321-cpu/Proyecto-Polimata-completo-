import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { cargarEstudio } from "@/lib/estudio";
import { fechaCorta } from "@/lib/fechas";
import { Titulo } from "@/components/ui";

const ESTADO: Record<string, { texto: string; clase: string }> = {
  pendiente: { texto: "Pendiente", clase: "bg-zinc-100 text-zinc-600" },
  hecha: { texto: "Dominada", clase: "bg-marca-claro text-marca" },
  repasar: { texto: "Repasar", clase: "bg-amber-100 text-amber-800" },
};

export default async function Estudio(props: PageProps<"/estudio">) {
  const { m } = await props.searchParams;
  const { supabase } = await requireUser();
  const { avance, lecciones } = await cargarEstudio(supabase);
  const elegida = avance.find((a) => a.id === m) ?? avance.find((a) => a.total > 0) ?? avance[0];
  const deMateria = lecciones.filter((l) => l.materia_id === elegida?.id).sort((a, b) => a.numero - b.numero);

  return (
    <main className="space-y-5">
      <Titulo>Estudio</Titulo>

      <section className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {avance.map((a) => (
          <Link
            key={a.id}
            href={`/estudio?m=${a.id}`}
            className={`tarjeta p-3 ${a.id === elegida?.id ? "ring-2 ring-marca" : ""} ${a.total === 0 ? "opacity-50" : ""}`}
          >
            <p className="text-xl">{a.icono}</p>
            <p className="truncate text-sm font-semibold">{a.nombre}</p>
            <div className="mt-2 h-1.5 rounded-full bg-zinc-100"><div className="h-1.5 rounded-full bg-marca" style={{ width: `${a.pct}%` }} /></div>
            <p className="mt-1 text-[11px] text-zinc-500">{a.total ? `${a.hechas}/${a.total} · ${a.pct}%` : "Próximamente"}</p>
          </Link>
        ))}
      </section>

      {elegida && (
        <section className="tarjeta">
          <h2 className="mb-2 text-lg font-bold">{elegida.icono} {elegida.nombre}: el mapa</h2>
          {deMateria.length === 0 ? (
            <p className="text-sm text-zinc-500">Esta materia aún no tiene lecciones. La armamos juntos, igual que Física.</p>
          ) : (
            <ol className="divide-y divide-zinc-100">
              {deMateria.map((l) => (
                <li key={l.id}>
                  <Link href={`/estudio/${l.id}`} className="flex items-center gap-3 py-2.5 text-sm hover:bg-zinc-50">
                    <span className="w-6 text-right tabular-nums text-zinc-400">{l.tipo === "jefe" ? "🏆" : l.numero}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{l.titulo}</span>
                      <span className="text-xs text-zinc-500">
                        {l.tipo === "kit" ? "Kit esencial · " : ""}
                        {l.fecha_programada ? fechaCorta(l.fecha_programada) : ""}
                        {l.proximo ? ` · repaso ${fechaCorta(l.proximo)}` : ""}
                      </span>
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${ESTADO[l.estado]?.clase}`}>{ESTADO[l.estado]?.texto}</span>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </main>
  );
}
