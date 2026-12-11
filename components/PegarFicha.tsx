"use client";
import { useMemo, useState } from "react";
import { leerFicha, N_BANCO, promptCorreccion, seAdivina, type Lectura } from "@/lib/bitacora";
import { copiar } from "./CopiarPrompt";

/**
 * Pegar la respuesta de la IA. Antes de guardar muestra qué leyó, sección por sección,
 * y ofrece el mensaje de corrección para la IA si algo vino mal.
 * Con `destino` «banco», lo pegado son preguntas de repaso pedidas aparte.
 * `guardar` devuelve el error, o null si quedó guardado.
 */
export function PegarFicha({ hayFicha, destino, guardar, cancelar }: {
  hayFicha: boolean;
  destino?: "banco";
  guardar: (texto: string) => Promise<string | null>;
  cancelar: () => void;
}) {
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [pista, setPista] = useState("");
  const [copiada, setCopiada] = useState(false);
  const lectura = useMemo(() => (texto.trim() ? leerFicha(texto, destino) : null), [texto, destino]);

  async function pegar() {
    setPista("");
    try {
      const t = await navigator.clipboard.readText();
      if (t.trim()) setTexto(t);
      else setPista("No hay nada copiado. Copia primero la respuesta de la IA.");
    } catch {
      setPista("Tu navegador no deja leer lo copiado. Mantén presionado el cuadro de abajo y elige «Pegar».");
    }
  }

  // Un examen o unas preguntas sueltas necesitan una ficha donde guardarse.
  const sinFicha = (lectura?.modo === "examen" || lectura?.modo === "banco") && !hayFicha;
  const puedeGuardar = !!lectura && !lectura.faltan.length && !sinFicha && !enviando;
  // Siempre hay salida: si la IA no siguió el formato, se le pide que lo rehaga.
  const corregible = !!lectura && lectura.modo !== "prompt" && texto.trim().length > 20 &&
    (lectura.modo === "nada" || sinFicha || lectura.faltan.length > 0 || lectura.avisos.length > 0);

  async function enviar() {
    if (!puedeGuardar) return;
    setEnviando(true);
    setError("");
    const e = await guardar(texto);
    setEnviando(false);
    if (e) setError(e);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-texto">{destino === "banco" ? "Pega las preguntas que te dio la IA" : "Pega la respuesta de la IA"}</p>
        <button type="button" onClick={cancelar} className="text-xs font-medium text-tenue hover:text-texto">Cancelar</button>
      </div>
      <button type="button" onClick={pegar} className="boton w-full">📋 Pegar lo que copiaste</button>
      {pista && <p className="text-xs text-coral">{pista}</p>}
      <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={texto ? 6 : 3} className="campo font-mono"
        placeholder="…o pégala aquí: el bloque completo que te dio la IA." aria-label="Respuesta de la IA" />
      {lectura && <Revision lectura={lectura} hayFicha={hayFicha} aparte={destino === "banco"} />}
      {error && <p className="text-sm text-coral">{error}</p>}
      {lectura && lectura.modo !== "prompt" && (
        <div className="flex flex-wrap gap-2">
          {lectura.modo !== "nada" && !sinFicha && (
            <button type="button" onClick={enviar} disabled={!puedeGuardar} className="boton flex-1">
              {enviando ? "Guardando…" : lectura.modo === "examen" ? "Guardar el examen" : lectura.modo === "banco" ? "Guardar las preguntas" : "Guardar en la bitácora"}
            </button>
          )}
          {corregible && (
            <button type="button" className={lectura.modo === "nada" || sinFicha ? "boton flex-1" : "boton-fantasma"}
              onClick={async () => {
                if (!(await copiar(promptCorreccion(lectura, hayFicha)))) return;
                setCopiada(true);
                setTimeout(() => setCopiada(false), 2500);
              }}>
              {copiada ? "✓ Copiada · pégala en tu IA" : lectura.modo === "nada" || sinFicha ? "📋 Copiar mensaje para que la IA lo rehaga" : "Copiar corrección"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

type Marca = "ok" | "medio" | "falta";
const COLOR_MARCA: Record<Marca, string> = { ok: "bg-menta", medio: "bg-[#e8a317]", falta: "bg-coral" };

/** `aparte`: se pidieron solo preguntas de repaso, así que no hace falta explicar por qué no vino la ficha. */
function Revision({ lectura, hayFicha, aparte }: { lectura: Lectura; hayFicha: boolean; aparte: boolean }) {
  if (lectura.modo === "prompt")
    return <p className="rounded-2xl bg-coral/10 px-3.5 py-3 text-sm text-coral">{lectura.faltan[0]}</p>;
  if (lectura.modo === "nada")
    return (
      <div className="rounded-2xl bg-coral/10 px-3.5 py-3 text-sm text-coral">
        <p className="font-semibold">La IA no usó el formato de la app, así que no puedo leerlo.</p>
        <p className="mt-1 text-texto">1. Toca el botón de abajo. 2. Pégalo en la misma conversación con la IA. 3. Copia su nueva respuesta y pégala aquí.</p>
      </div>
    );
  const { ficha, preguntas, banco } = lectura;
  const cuenta = (n: number, meta: number): Marca => (n === meta ? "ok" : n ? "medio" : "falta");
  const filas: [string, Marca, string?][] =
    lectura.modo === "ficha"
      ? [
          ["De qué trata", ficha.trata ? "ok" : "falta"],
          ["Concepto", ficha.concepto ? "ok" : "falta"],
          ["Cómo distinguirlo", ficha.distinguir.length ? "ok" : "falta"],
          ["Concepto ancla", ficha.ancla ? "ok" : "falta"],
          ["Lo que debes recordar", cuenta(ficha.recordar.length, 3), `${ficha.recordar.length} de 3`],
          ["Pregunta para pensar", ficha.pregunta ? "ok" : "falta"],
          ["Hechos reveladores", cuenta(ficha.hechos.length, 2), `${ficha.hechos.length} de 2`],
        ]
      : [];
  // En la ficha el examen corto trae 6; un examen pedido aparte puede traer las que elegiste.
  if (lectura.modo !== "banco") {
    const minimo = lectura.modo === "ficha" ? 6 : 1;
    filas.push(["Examen", preguntas.length >= minimo ? "ok" : preguntas.length ? "medio" : "falta",
      lectura.modo === "ficha" ? `${preguntas.length} de 6 preguntas` : `${preguntas.length} ${preguntas.length === 1 ? "pregunta" : "preguntas"}`]);
  }
  if (lectura.modo !== "examen")
    filas.push(["Preguntas de repaso", banco.length >= N_BANCO ? "ok" : banco.length ? "medio" : "falta", `${banco.length} de ${N_BANCO}`]);
  const porPregunta = lectura.avisos.filter((a) => /^(Preguntas de repaso, )?P\d/.test(a));
  return (
    <div className="rounded-2xl bg-panel-2 p-3.5">
      {lectura.modo === "examen" && (
        <p className="mb-2 text-sm text-texto">
          {hayFicha
            ? "Vino solo un examen: reemplaza al examen que tenías."
            : "Vino solo el examen, sin la ficha. Toca el botón de abajo, pégalo en la IA y te devuelve la ficha completa con el examen."}
        </p>
      )}
      {lectura.modo === "banco" && (
        <p className="mb-2 text-sm text-texto">
          {aparte || hayFicha
            ? "Se guardan con tus preguntas de repaso."
            : "Vinieron solo preguntas de repaso, sin la ficha. Toca el botón de abajo, pégalo en la IA y te devuelve la ficha completa."}
        </p>
      )}
      <ul className="space-y-1 text-sm">
        {filas.map(([nombre, marca, extra]) => (
          <li key={nombre} className="flex items-center gap-2">
            <span className={`grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white ${COLOR_MARCA[marca]}`}>
              {marca === "ok" ? "✓" : marca === "medio" ? "!" : "✕"}
            </span>
            <span className="flex-1 text-texto">{nombre}</span>
            {extra && marca !== "ok" && <span className="text-xs text-tenue">{extra}</span>}
          </li>
        ))}
      </ul>
      {porPregunta.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs text-suave">
          {porPregunta.map((d) => <li key={d}>⚠ {d}</li>)}
        </ul>
      )}
      {seAdivina(lectura) && (
        <p className="mt-2 rounded-xl bg-coral/10 px-3 py-2 text-xs text-coral">
          ⚠ En {lectura.largas} de {lectura.deOpcion} preguntas de opción la correcta es la más larga: se adivinan sin saber.
          Toca «Copiar corrección» y pégala en la IA para que las arregle.
        </p>
      )}
      {lectura.faltan.length > 0 ? (
        <p className="mt-2 text-xs font-medium text-coral">{lectura.faltan[0]} Así no se puede guardar: toca «Copiar corrección» y pégalo en la IA.</p>
      ) : (
        lectura.avisos.length > 0 && <p className="mt-2 text-xs text-tenue">Puedes guardarla así o pedirle la corrección a la IA.</p>
      )}
    </div>
  );
}
