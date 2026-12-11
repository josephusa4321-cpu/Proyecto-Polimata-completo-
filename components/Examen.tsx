"use client";
import { useState } from "react";
import type { Confianza, Nota, Pregunta, Propia, Respuesta, Resultado } from "@/lib/bitacora";
import { cuando } from "@/lib/fechas";
import { TextoRico } from "./TextoRico";

const CONFIANZAS: { v: Confianza; texto: string }[] = [
  { v: "seguro", texto: "Seguro" },
  { v: "dudo", texto: "Dudo" },
  { v: "adivino", texto: "Adivino" },
];
const PROPIAS: { v: Propia; texto: string; clase: string }[] = [
  { v: "mal", texto: "Mal", clase: "bg-coral" },
  { v: "medias", texto: "A medias", clase: "bg-[#e8a317]" },
  { v: "bien", texto: "Bien", clase: "bg-menta" },
];
const VEREDICTO: Record<Nota, string> = {
  facil: "¡Excelente! Subes de nivel.",
  bien: "¡Bien! Subes de nivel.",
  dificil: "A medias: repites este intervalo.",
  otra: "Toca volver a empezar: repasas mañana.",
};
const coma = (n: number) => String(n).replace(".", ",");

/**
 * El examen dentro de la app, una pregunta a la vez.
 * Opción: eliges, dices qué tan seguro estás y se revela. Abierta: escribes, ves la
 * respuesta modelo y te calificas. `enviar` devuelve el error o el resultado del servidor.
 * `repaso`: son preguntas nuevas de un repaso; las falladas no se repiten.
 */
export function Examen({ preguntas, enviar, terminar, textoFinal = "Listo", repaso = false }: {
  preguntas: Pregunta[];
  enviar: (r: Respuesta[]) => Promise<string | { resultado: Resultado; proximo: string }>;
  terminar: () => void;
  textoFinal?: string;
  repaso?: boolean;
}) {
  const [i, setI] = useState(0);
  const [respuestas, setRespuestas] = useState<Respuesta[]>([]);
  const [elegida, setElegida] = useState<string | null>(null);
  const [confianza, setConfianza] = useState<Confianza | null>(null);
  const [escrito, setEscrito] = useState("");
  const [visto, setVisto] = useState(false);
  const [fin, setFin] = useState<{ resultado: Resultado; proximo: string } | null>(null);
  const [error, setError] = useState("");

  async function mandar(todas: Respuesta[]) {
    setError("");
    const r = await enviar(todas);
    if (typeof r === "string") setError(r);
    else setFin(r);
  }

  function siguiente(r: Respuesta) {
    const todas = [...respuestas, r];
    setRespuestas(todas);
    setElegida(null);
    setConfianza(null);
    setEscrito("");
    setVisto(false);
    if (i + 1 < preguntas.length) setI(i + 1);
    else void mandar(todas);
  }

  if (fin) return <Resumen preguntas={preguntas} fin={fin} terminar={terminar} textoFinal={textoFinal} repaso={repaso} />;
  if (respuestas.length === preguntas.length)
    return (
      <div className="space-y-3 py-6 text-center">
        {error ? (
          <>
            <p className="text-sm text-coral">{error}</p>
            <button type="button" onClick={() => mandar(respuestas)} className="boton">Reintentar</button>
          </>
        ) : (
          <p className="text-sm text-suave">Calificando…</p>
        )}
      </div>
    );

  const p = preguntas[i];
  const revelada = confianza !== null;
  const acierto = elegida === p.correcta;
  const ultima = i + 1 === preguntas.length;

  return (
    <div className="space-y-4">
      <div>
        <div className="flex justify-between text-xs text-tenue">
          <span>Pregunta {i + 1} de {preguntas.length}</span>
          <span>{p.tipo === "opcion" ? "Elige una" : "Responde sin mirar"}</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-panel-3">
          <div className="h-full rounded-full bg-oro transition-all" style={{ width: `${(i / preguntas.length) * 100}%` }} />
        </div>
      </div>
      <TextoRico texto={p.texto} className="text-[17px] font-medium leading-snug text-texto" />

      {p.tipo === "opcion" ? (
        <>
          <ul className="space-y-2">
            {p.opciones.map((o) => {
              const esElegida = elegida === o.letra;
              const clase = !revelada
                ? esElegida ? "border-texto bg-panel-2" : "border-linea-2 hover:border-texto/40"
                : o.letra === p.correcta ? "border-menta bg-menta/10" : esElegida ? "border-coral bg-coral/10" : "border-linea opacity-60";
              return (
                // La clave lleva el número de pregunta: así los colores de la anterior no se desvanecen sobre la nueva.
                <li key={`${p.n}-${o.letra}`}>
                  <button type="button" disabled={revelada} onClick={() => setElegida(o.letra)}
                    className={`flex w-full gap-3 rounded-2xl border-2 px-3.5 py-3 text-left text-sm transition ${clase}`}>
                    <span className="cifra font-bold text-texto">{o.letra}</span>
                    <TextoRico texto={o.texto} enLinea className="flex-1 text-texto" />
                  </button>
                </li>
              );
            })}
          </ul>
          {elegida && !revelada && (
            <div>
              <p className="etiqueta">¿Qué tan seguro estás?</p>
              <div className="grid grid-cols-3 gap-2">
                {CONFIANZAS.map((c) => (
                  <button key={c.v} type="button" onClick={() => setConfianza(c.v)} className="boton-fantasma">{c.texto}</button>
                ))}
              </div>
            </div>
          )}
          {revelada && (
            <div className="space-y-3">
              <p className={`text-sm font-semibold ${acierto ? "text-menta" : "text-coral"}`}>{acierto ? "✓ Correcto" : `✕ Era la ${p.correcta}`}</p>
              {!acierto && confianza === "seguro" && (
                <p className="rounded-xl bg-coral/10 px-3 py-2 text-xs text-coral">Falsa seguridad: estabas seguro y fallaste. Es lo primero que conviene repasar.</p>
              )}
              {acierto && confianza === "adivino" && (
                <p className="rounded-xl bg-[#e8a317]/10 px-3 py-2 text-xs text-[#9a6a06]">Acertaste adivinando: cuenta, pero queda para repasar.</p>
              )}
              {p.porque && (
                <div className="text-sm text-suave">
                  <p className="etiqueta">Por qué</p>
                  <TextoRico texto={p.porque} />
                </div>
              )}
              <button type="button" onClick={() => siguiente({ n: p.n, elegida: elegida!, confianza: confianza! })} className="boton w-full">
                {ultima ? "Ver mi resultado" : "Siguiente"}
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          <textarea value={escrito} onChange={(e) => setEscrito(e.target.value)} rows={4} readOnly={visto} className="campo"
            placeholder="Escribe tu respuesta sin mirar la ficha." aria-label="Tu respuesta" />
          {!visto ? (
            <button type="button" onClick={() => setVisto(true)} className="boton w-full">Ver la respuesta modelo</button>
          ) : (
            <div className="space-y-3">
              <div className="rounded-2xl bg-menta/10 px-3.5 py-3">
                <p className="text-xs font-semibold text-menta">Respuesta modelo</p>
                <TextoRico texto={p.respuesta} className="mt-1 text-sm text-texto" />
              </div>
              <p className="etiqueta">Compárala con la tuya. ¿Cómo te fue?</p>
              <div className="grid grid-cols-3 gap-2">
                {PROPIAS.map((x) => (
                  <button key={x.v} type="button" onClick={() => siguiente({ n: p.n, propia: x.v, texto: escrito })}
                    className={`rounded-xl px-3 py-2.5 text-sm font-semibold text-white transition active:scale-95 ${x.clase}`}>
                    {x.texto}
                  </button>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Resumen({ preguntas, fin, terminar, textoFinal, repaso }: {
  preguntas: Pregunta[];
  fin: { resultado: Resultado; proximo: string };
  terminar: () => void;
  textoFinal: string;
  repaso: boolean;
}) {
  const r = fin.resultado;
  const lista = (ns: number[]) =>
    ns.map((n) => {
      const p = preguntas.find((x) => x.n === n);
      return (
        <li key={n} className="mt-1 text-xs text-texto">
          <TextoRico texto={p ? p.texto : `Pregunta ${n}`} enLinea />
        </li>
      );
    });
  return (
    <div className="space-y-4 text-center">
      <p className="kicker">Resultado</p>
      <p className="cifra text-5xl text-texto">
        {coma(r.puntaje)}
        <span className="text-2xl text-tenue"> / {r.total}</span>
      </p>
      <p className="text-sm font-semibold text-texto">{VEREDICTO[r.nota]}</p>
      <p className="text-sm text-suave">Próximo repaso: <b className="text-texto">{cuando(fin.proximo)}</b></p>
      {r.falsas.length > 0 && (
        <div className="rounded-2xl bg-coral/10 p-3 text-left">
          <p className="text-xs font-semibold text-coral">Falsas seguridades · {r.falsas.length}</p>
          <p className="text-[11px] text-suave">Estabas seguro y fallaste.</p>
          <ul>{lista(r.falsas)}</ul>
        </div>
      )}
      {r.suerte.length > 0 && (
        <div className="rounded-2xl bg-[#e8a317]/10 p-3 text-left">
          <p className="text-xs font-semibold text-[#9a6a06]">Acertaste adivinando · {r.suerte.length}</p>
          <ul>{lista(r.suerte)}</ul>
        </div>
      )}
      {r.pendientes.length > 0 && (
        <p className="text-xs text-tenue">
          {repaso
            ? "Las que fallaste no se repiten: el tema vuelve antes, con preguntas nuevas sobre la misma idea."
            : `En tus próximos repasos verás otra vez las ${r.pendientes.length} que fallaste o adivinaste.`}
        </p>
      )}
      <button type="button" onClick={terminar} className="boton w-full">{textoFinal}</button>
    </div>
  );
}
