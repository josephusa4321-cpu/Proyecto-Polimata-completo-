import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { cargarEstudio } from "@/lib/estudio";
import { fechaCorta, hoy } from "@/lib/fechas";
import { Anillo, Titulo, Vacio } from "@/components/ui";

const ESTADO: Record<string, { texto: string; nodo: string; chip: string }> = {
  pendiente: { texto: "Pendiente", nodo: "border-linea-2 bg-panel text-tenue", chip: "text-tenue" },
  hecha: { texto: "Dominada", nodo: "border-menta bg-menta text-tinta", chip: "text-menta" },
  repasar: { texto: "Repasar", nodo: "border-oro bg-oro/20 text-oro", chip: "text-oro" },
};

export default async function Estudio(props: PageProps<"/estudio">) {
  const { m } = await props.searchParams;
  const { supabase } = await requireUser();
  const { avance, lecciones } = await cargarEstudio(supabase);
  const elegida = avance.find((a) => a.id === m) ?? avance.find((a) => a.total > 0) ?? avance[0];
  const deMateria = lecciones.filter((l) => l.materia_id === elegida?.id).sort((a, b) => a.numero - b.numero);
  const dia = hoy();
  // La "actual" es la primera pendiente: el nodo que brilla en el mapa.
  const actual = deMateria.find((l) => l.estado === "pendiente");
  const totalHechas = avance.reduce((s, a) => s + a.hechas, 0);
  const totalLecciones = avance.reduce((s, a) => s + a.total, 0);

  return (
    <main className="entrada mx-auto max-w-3xl space-y-8">
      <Titulo kicker="Estudio" accion={<span className="cifra text-sm text-tenue">{totalHechas}/{totalLecciones} lecciones</span>}>Tu mapa</Titulo>

      {/* Materias */}
      <section className="-mx-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
        <ul className="flex gap-2.5">
          {avance.map((a) => {
            const sel = a.id === elegida?.id;
            return (
              <li key={a.id}>
                <Link href={`/estudio?m=${a.id}`}
                  className={`flex w-28 flex-col items-center gap-2 rounded-3xl border px-2 py-4 text-center transition ${
                    sel ? "border-oro/50 bg-oro/10" : "border-linea bg-panel/60 hover:border-linea-2"} ${a.total === 0 ? "opacity-45" : ""}`}>
                  <Anillo pct={a.pct} tam={52} grosor={4}><span className="text-xl">{a.icono}</span></Anillo>
                  <span className={`line-clamp-2 text-xs font-medium leading-tight ${sel ? "text-texto" : "text-suave"}`}>{a.nombre}</span>
                  <span className="cifra text-[10px] text-tenue">{a.total ? `${a.pct}%` : "pronto"}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Mapa de la materia */}
      {elegida && (
        <section>
          <div className="mb-5 flex items-end justify-between gap-3">
            <h2 className="display text-3xl leading-none text-texto">{elegida.icono} {elegida.nombre}</h2>
            {elegida.total > 0 && <span className="cifra text-sm text-oro">{elegida.hechas}/{elegida.total}</span>}
          </div>

          {deMateria.length === 0 ? (
            <Vacio>Esta materia aún no tiene lecciones. La armamos juntos, igual que Física.</Vacio>
          ) : (
            <ol className="relative">
              <span aria-hidden className="absolute bottom-6 left-[1.2rem] top-6 w-px bg-gradient-to-b from-oro/60 via-linea-2 to-transparent" />
              {deMateria.map((l) => {
                const e = ESTADO[l.estado] ?? ESTADO.pendiente;
                const esActual = l.id === actual?.id;
                const jefe = l.tipo === "jefe";
                return (
                  <li key={l.id} className="relative">
                    <Link href={`/estudio/${l.id}`} className={`group flex items-start gap-4 rounded-2xl py-2.5 pr-2 transition hover:bg-panel/60 ${esActual ? "my-2 bg-panel/80 ring-1 ring-oro/30" : ""}`}>
                      <span className={`cifra relative z-[1] grid size-10 shrink-0 place-items-center rounded-full border text-sm font-semibold ${
                        esActual ? "latido border-oro bg-oro text-tinta" : e.nodo} ${jefe ? "rounded-xl" : ""}`}>
                        {jefe ? "★" : l.estado === "hecha" ? "✓" : l.numero}
                      </span>
                      <span className="min-w-0 flex-1 pt-1">
                        {esActual && <span className="kicker mb-0.5 block">Sigue esta</span>}
                        <span className={`block leading-snug ${esActual ? "display text-lg text-texto" : l.estado === "pendiente" ? "text-sm text-suave group-hover:text-texto" : "text-sm text-texto"}`}>
                          {l.titulo}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-tenue">
                          {l.tipo === "kit" && "Kit esencial · "}
                          {l.estado !== "pendiente" && <span className={e.chip}>{e.texto}{l.puntaje !== null ? ` ${l.puntaje}/6` : ""} · </span>}
                          {l.proximo ? `repaso ${fechaCorta(l.proximo)}` : l.fecha_programada ? (l.fecha_programada <= dia && l.estado === "pendiente" ? "para hoy" : fechaCorta(l.fecha_programada)) : ""}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}
    </main>
  );
}
