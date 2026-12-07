"use client";
import Link from "next/link";
import { useState } from "react";
import type { Sugerencia, Tiempo } from "@/lib/ahora";

const TIEMPOS: { t: Tiempo; texto: string }[] = [
  { t: "5", texto: "5 min" },
  { t: "15", texto: "15 min" },
  { t: "45", texto: "45 min +" },
];

/**
 * «¿Qué hago ahora?»: eliges cuánto tiempo tienes y la app te da UNA cosa.
 * Sin listas que elegir: si esa no te sirve, «Dame otra».
 */
export function QueHago({ opciones }: { opciones: Record<Tiempo, Sugerencia[]> }) {
  const [tiempo, setTiempo] = useState<Tiempo | null>(null);
  const [i, setI] = useState(0);
  const lista = tiempo ? opciones[tiempo] : [];
  const s = lista.length ? lista[i % lista.length] : null;

  return (
    <section className="tarjeta" aria-labelledby="que-hago">
      <h2 id="que-hago" className="display text-2xl text-texto">¿Qué hago ahora?</h2>
      <p className="mt-0.5 text-sm text-suave">¿Cuánto tiempo tienes?</p>
      <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Tiempo que tienes">
        {TIEMPOS.map(({ t, texto }) => (
          <button key={t} type="button" aria-pressed={tiempo === t}
            onClick={() => { setTiempo(t); setI(0); }}
            className={`rounded-2xl px-2 py-3 text-sm font-semibold transition active:scale-95 ${
              tiempo === t ? "bg-texto text-white" : "border border-linea-2 bg-panel text-suave hover:text-texto"}`}>
            {texto}
          </button>
        ))}
      </div>

      {s && (
        <div key={`${tiempo}-${i}`} className="mt-4 rounded-2xl bg-panel-2 p-4" style={{ animation: "subir .2s ease-out both" }} aria-live="polite">
          <div className="flex items-start gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-panel text-2xl" aria-hidden>{s.icono}</span>
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold leading-snug text-texto">{s.titulo}</p>
              <p className="mt-1 text-sm text-suave">{s.detalle}</p>
            </div>
          </div>
          <Link href={s.href} className="boton mt-4 w-full py-3">{s.boton} →</Link>
          {lista.length > 1 && (
            <button type="button" onClick={() => setI((x) => x + 1)} className="mt-2 w-full py-1.5 text-xs font-medium text-tenue hover:text-texto">
              Dame otra · {(i % lista.length) + 1} de {lista.length}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
