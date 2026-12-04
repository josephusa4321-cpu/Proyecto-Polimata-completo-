import type { ReactNode } from "react";
import type { Ficha } from "@/lib/bitacora";
import { TextoRico } from "./TextoRico";

type Parte = "trata" | "concepto" | "distinguir" | "ancla" | "recordar" | "pregunta" | "hechos" | "fuentes";
const TODAS: Parte[] = ["trata", "concepto", "distinguir", "ancla", "recordar", "pregunta", "hechos", "fuentes"];

/** La ficha guardada de un tema. `partes` elige qué mostrar (al repasar, solo lo esencial). */
export function FichaVista({ ficha, partes = TODAS }: { ficha: Ficha; partes?: Parte[] }) {
  const ver = (p: Parte) => partes.includes(p);
  return (
    <div className="space-y-5 text-[15px] leading-relaxed text-suave">
      {ver("trata") && ficha.trata && (
        <Seccion titulo="De qué trata">
          <TextoRico texto={ficha.trata} />
        </Seccion>
      )}
      {ver("concepto") && ficha.concepto && (
        <Seccion titulo="Concepto">
          <TextoRico texto={ficha.concepto} className="text-texto" />
        </Seccion>
      )}
      {ver("distinguir") && ficha.distinguir?.length > 0 && (
        <Seccion titulo="Cómo distinguirlo">
          <ul className="space-y-2">
            {ficha.distinguir.map((d, i) => (
              <li key={i} className="flex gap-2">
                <span aria-hidden className="text-tenue">↔</span>
                <TextoRico texto={d} />
              </li>
            ))}
          </ul>
        </Seccion>
      )}
      {ver("ancla") && ficha.ancla && (
        <div className="rounded-2xl bg-marca-claro px-4 py-3">
          <p className="text-xs font-semibold text-oro">⚓ Concepto ancla</p>
          <TextoRico texto={ficha.ancla} className="mt-1 text-texto" />
        </div>
      )}
      {ver("recordar") && ficha.recordar.length > 0 && (
        <Seccion titulo="Lo que debes recordar">
          <ol className="space-y-2">
            {ficha.recordar.map((r, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="cifra mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-texto text-xs text-white">{i + 1}</span>
                <TextoRico texto={r} className="text-texto" />
              </li>
            ))}
          </ol>
        </Seccion>
      )}
      {ver("pregunta") && ficha.pregunta && (
        <Seccion titulo="Pregunta para pensar">
          <div className="rounded-2xl border border-dashed border-linea-2 px-4 py-3">
            <TextoRico texto={ficha.pregunta} className="text-texto" />
          </div>
        </Seccion>
      )}
      {ver("hechos") && ficha.hechos.length > 0 && (
        <Seccion titulo="Hechos reveladores">
          <ul className="space-y-2">
            {ficha.hechos.map((h, i) => (
              <li key={i} className="flex gap-2">
                <span aria-hidden>💡</span>
                <TextoRico texto={h} />
              </li>
            ))}
          </ul>
        </Seccion>
      )}
      {ver("fuentes") && ficha.fuentes.length > 0 && (
        <Seccion titulo="Fuentes">
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {ficha.fuentes.map((f, i) => (
              <li key={i}>
                <TextoRico texto={f} enLinea />
              </li>
            ))}
          </ul>
        </Seccion>
      )}
    </div>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section>
      <p className="etiqueta">{titulo}</p>
      {children}
    </section>
  );
}
