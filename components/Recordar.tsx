"use client";
import { useState } from "react";
import { agendar, diagramaDe, nivelDe, NIVELES, NOTAS, preguntaDeRepaso, promptExaminador, type Ficha, type Nota, type Pregunta } from "@/lib/bitacora";
import { cuando } from "@/lib/fechas";
import { CopiarPrompt } from "./CopiarPrompt";
import { DiagramaCiego } from "./DiagramaCiego";
import { FichaVista } from "./FichaVista";
import { TextoRico } from "./TextoRico";

const COLOR: Record<Nota, string> = { otra: "bg-coral", dificil: "bg-[#e8a317]", bien: "bg-menta", facil: "bg-cielo" };

/**
 * Repaso a ciegas: la pregunta, el diagrama con las cajas tapadas (si la ficha trae uno),
 * lo que recuerdas sin mirar, la ficha revelada y tu nota.
 * Debajo de cada nota se ve cuándo volverá el tema. `enviar` devuelve el error o la fecha.
 */
export function Recordar({ titulo, ficha, pendientes, nivel, anterior, enviar, terminar, textoFinal = "Listo" }: {
  titulo: string;
  ficha: Ficha;
  pendientes: Pregunta[];
  nivel: number;
  anterior?: string | null;
  enviar: (nota: Nota, respuesta: string) => Promise<string | { proximo: string }>;
  terminar: () => void;
  textoFinal?: string;
}) {
  const [escrito, setEscrito] = useState("");
  const [revelado, setRevelado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [fin, setFin] = useState<{ nota: Nota; proximo: string } | null>(null);
  const diagrama = diagramaDe(ficha);
  const escalon = nivelDe(nivel);
  const numero = NIVELES.indexOf(escalon) + 1;

  async function calificar(nota: Nota) {
    setEnviando(true);
    setError("");
    const r = await enviar(nota, escrito);
    setEnviando(false);
    if (typeof r === "string") setError(r);
    else setFin({ nota, proximo: r.proximo });
  }

  if (fin)
    return (
      <div className="space-y-3 py-4 text-center">
        <p className="text-4xl" aria-hidden>{fin.nota === "otra" ? "🔁" : fin.nota === "dificil" ? "💪" : "🎉"}</p>
        <p className="text-sm text-suave">Próximo repaso: <b className="text-texto">{cuando(fin.proximo)}</b></p>
        <button type="button" onClick={terminar} className="boton w-full">{textoFinal}</button>
      </div>
    );

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between gap-3">
          <p className="kicker">Sin mirar · nivel {numero} de {NIVELES.length}: {escalon.nombre}</p>
          <span className="flex shrink-0 gap-1" aria-hidden>
            {NIVELES.map((n, k) => <span key={n.nombre} className={`h-1.5 w-4 rounded-full ${k < numero ? "bg-oro" : "bg-panel-3"}`} />)}
          </span>
        </div>
        <p className="mt-2 text-[17px] font-medium leading-snug text-texto">{escalon.reto}</p>
        {numero <= 2 && ficha.pregunta && (
          <div className="mt-2 rounded-2xl bg-panel-2 px-3.5 py-2.5">
            <p className="etiqueta">Un caso para empezar</p>
            <TextoRico texto={preguntaDeRepaso(titulo, ficha)} className="text-sm text-suave" />
          </div>
        )}
      </div>
      {!revelado ? (
        <>
          {diagrama && <DiagramaCiego codigo={diagrama} />}
          <textarea value={escrito} onChange={(e) => setEscrito(e.target.value)} rows={5} className="campo" aria-label="Lo que recuerdas"
            placeholder="Escribe todo lo que recuerdes, aunque sea poco. El esfuerzo de recordar es lo que lo fija." />
          <button type="button" onClick={() => setRevelado(true)} className="boton w-full">
            {escrito.trim() ? "Revelar la ficha" : "No me acuerdo · revelar"}
          </button>
          <details className="group rounded-2xl border border-linea px-3.5 py-3">
            <summary className="cursor-pointer list-none text-sm font-medium text-texto">
              <span className="inline-block transition group-open:rotate-90" aria-hidden>▸</span> 🎓 ¿Quieres un examen de verdad? Examen oral con tu IA
            </summary>
            <p className="mt-2 text-xs text-suave">
              La IA te pregunta de una en una, no te da la respuesta y sube la dificultad. Al final te dice tu nota y tus huecos. Vuelve aquí, revela la ficha y marca esa misma nota.
            </p>
            <div className="mt-2.5"><CopiarPrompt texto={promptExaminador({ titulo, ficha, nivel })} etiqueta={`Copiar examen oral · nivel ${numero}`} /></div>
          </details>
        </>
      ) : (
        <>
          {escrito.trim() && (
            <div className="rounded-2xl bg-panel-2 px-3.5 py-3">
              <p className="etiqueta">Lo que escribiste</p>
              <p className="whitespace-pre-wrap text-sm text-texto">{escrito}</p>
            </div>
          )}
          <div className="rounded-2xl border border-linea-2 p-4">
            <FichaVista ficha={ficha} partes={["concepto", "distinguir", "ancla", "recordar"]} />
          </div>
          {pendientes.length > 0 && (
            <div className="rounded-2xl bg-coral/10 p-3.5">
              <p className="text-xs font-semibold text-coral">Te faltaron en el examen</p>
              <ul className="mt-1.5 space-y-2">
                {pendientes.map((p) => {
                  const buena = p.opciones.find((o) => o.letra === p.correcta);
                  return (
                    <li key={p.n} className="text-sm">
                      <TextoRico texto={p.texto} enLinea className="text-texto" />
                      <span className="mt-0.5 block text-menta">
                        → <TextoRico texto={p.tipo === "opcion" ? `${p.correcta}) ${buena?.texto ?? ""}` : p.respuesta} enLinea />
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          {anterior && (
            <details className="group text-xs text-tenue">
              <summary className="cursor-pointer list-none hover:text-texto">
                <span className="inline-block transition group-open:rotate-90" aria-hidden>▸</span> Lo que escribiste la vez pasada
              </summary>
              <p className="mt-1 whitespace-pre-wrap">{anterior}</p>
            </details>
          )}
          <div>
            <p className="etiqueta">¿Qué tan bien lo recordaste?</p>
            <div className="grid grid-cols-4 gap-1.5">
              {NOTAS.map(({ nota, texto }) => {
                const { dias } = agendar(nivel, nota);
                return (
                  <button key={nota} type="button" disabled={enviando} onClick={() => calificar(nota)}
                    className={`rounded-xl px-1 py-2.5 text-center text-white transition active:scale-95 disabled:opacity-50 ${COLOR[nota]}`}>
                    <span className="block text-sm font-semibold">{texto}</span>
                    <span className="block text-[11px] opacity-85">{dias === 1 ? "mañana" : `${dias} días`}</span>
                  </button>
                );
              })}
            </div>
          </div>
          {error && <p className="text-sm text-coral">{error}</p>}
        </>
      )}
    </div>
  );
}
