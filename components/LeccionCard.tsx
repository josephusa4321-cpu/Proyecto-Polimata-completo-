import Link from "next/link";
import { CopiarPrompt } from "./CopiarPrompt";
import { marcarLeccion } from "@/app/acciones";
import type { LeccionLista } from "@/lib/estudio";

const TIPO: Record<string, string> = { kit: "Kit esencial", nucleo: "Núcleo", combo: "Combo", jefe: "🏆 Jefe" };

/** La tarjeta de una lección: el gancho, los botones de copiar y «Ya la hice». */
export function LeccionCard({ l, detalle = true }: { l: LeccionLista; detalle?: boolean }) {
  return (
    <article className="tarjeta space-y-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-marca">
          {l.materia.icono} {l.materia.nombre} · Lección {l.numero} · {TIPO[l.tipo] ?? l.tipo}
        </p>
        <h3 className="mt-1 text-lg font-bold leading-snug">
          {detalle ? <Link href={`/estudio/${l.id}`} className="hover:underline">{l.titulo}</Link> : l.titulo}
        </h3>
      </div>
      {l.sabias_que && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
          <span className="font-semibold">¿Sabías que…?</span> {l.sabias_que}
        </p>
      )}
      <div className="space-y-2">
        <CopiarPrompt texto={l.prompt} etiqueta="📋 Copiar prompt y estudiar" />
        <CopiarPrompt texto={l.tarjeta} etiqueta="Copiar solo la tarjeta (si ya guardaste el método en tu IA)" secundario />
      </div>
      <details className="rounded-xl border border-zinc-200 p-3">
        <summary className="cursor-pointer text-sm font-semibold">✅ Ya la hice</summary>
        <form action={marcarLeccion} className="mt-3 space-y-3">
          <input type="hidden" name="id" value={l.id} />
          <label className="etiqueta" htmlFor={`reg-${l.id}`}>Pega aquí el REGISTRO que te dio la IA (la app lee el puntaje sola)</label>
          <textarea id={`reg-${l.id}`} name="registro" rows={4} className="campo" placeholder="REGISTRO · Física · … Puntaje: 5/6 …" />
          <div>
            <p className="etiqueta">…o elige tu puntaje (de 6)</p>
            <div className="flex flex-wrap gap-1.5">
              {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                <label key={n} className="cursor-pointer">
                  <input type="radio" name="puntaje" value={n} className="peer sr-only" />
                  <span className="grid size-10 place-items-center rounded-lg border border-zinc-300 text-sm font-semibold peer-checked:border-marca peer-checked:bg-marca peer-checked:text-white">{n}</span>
                </label>
              ))}
            </div>
          </div>
          <button className="boton w-full">Guardar</button>
          <p className="text-xs text-zinc-500">Con 5 o 6 queda dominada; con menos, te la vuelvo a poner mañana para repasar.</p>
        </form>
      </details>
    </article>
  );
}
