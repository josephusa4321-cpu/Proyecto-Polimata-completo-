import Link from "next/link";
import { CopiarPrompt } from "./CopiarPrompt";
import { marcarLeccion } from "@/app/acciones";
import type { LeccionLista } from "@/lib/estudio";

const TIPO: Record<string, string> = { kit: "Kit esencial", nucleo: "Núcleo", combo: "Combo", jefe: "Jefe final" };

/** La tarjeta de una lección: el gancho, el botón de copiar y «Ya la hice». */
export function LeccionCard({ l, detalle = true }: { l: LeccionLista; detalle?: boolean }) {
  return (
    <article className="relative overflow-hidden rounded-[2rem] border border-oro/25 bg-gradient-to-br from-panel-2 via-panel to-tinta p-5 sm:p-6">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-oro/15 blur-3xl" />
      <div aria-hidden className="display pointer-events-none absolute -bottom-6 right-3 text-[9rem] leading-none text-oro/[0.06]">{l.numero}</div>

      <div className="relative space-y-4">
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em]">
          <span className="rounded-full bg-oro/15 px-2.5 py-1 text-oro">{l.materia.icono} {l.materia.nombre}</span>
          <span className="text-tenue">Lección {l.numero} · {TIPO[l.tipo] ?? l.tipo}</span>
        </div>

        <h3 className="display text-[1.7rem] leading-[1.1] text-texto">
          {detalle ? <Link href={`/estudio/${l.id}`} className="decoration-oro/50 underline-offset-4 hover:underline">{l.titulo}</Link> : l.titulo}
        </h3>

        {l.sabias_que && (
          <blockquote className="border-l-2 border-oro pl-4">
            <p className="kicker mb-1">¿Sabías que…?</p>
            <p className="text-[1.05rem] font-medium leading-snug text-texto/90">{l.sabias_que}</p>
          </blockquote>
        )}

        <div className="space-y-1 pt-1">
          <CopiarPrompt texto={l.prompt} etiqueta="Copiar prompt y estudiar" />
          <CopiarPrompt texto={l.tarjeta} etiqueta="Copiar solo la tarjeta (si tu IA ya tiene el método)" secundario />
        </div>

        <details className="group rounded-2xl border border-linea bg-panel-2">
          <summary className="flex cursor-pointer items-center justify-between px-4 py-3 text-sm font-semibold text-texto">
            Ya la hice · guardar resultado
            <span className="text-tenue transition group-open:rotate-45">＋</span>
          </summary>
          <form action={marcarLeccion} className="space-y-4 px-4 pb-4">
            <input type="hidden" name="id" value={l.id} />
            <div>
              <label className="etiqueta" htmlFor={`reg-${l.id}`}>Pega el REGISTRO de la IA (leo el puntaje sola)</label>
              <textarea id={`reg-${l.id}`} name="registro" rows={4} className="campo" placeholder="REGISTRO · Física · … Puntaje: 5/6 …" />
            </div>
            <div>
              <p className="etiqueta">…o toca tu puntaje</p>
              <div className="grid grid-cols-7 gap-1.5">
                {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                  <label key={n} className="cursor-pointer">
                    <input type="radio" name="puntaje" value={n} className="peer sr-only" />
                    <span className={`cifra grid h-11 place-items-center rounded-xl border border-linea-2 text-sm font-semibold text-suave transition peer-checked:text-tinta ${n >= 5 ? "peer-checked:border-menta peer-checked:bg-menta" : "peer-checked:border-oro peer-checked:bg-oro"}`}>{n}</span>
                  </label>
                ))}
              </div>
            </div>
            <button className="boton w-full py-3">Guardar</button>
            <p className="text-center text-xs text-tenue">5 o 6 = dominada. Menos de 5 = te la repongo mañana.</p>
          </form>
        </details>
      </div>
    </article>
  );
}
