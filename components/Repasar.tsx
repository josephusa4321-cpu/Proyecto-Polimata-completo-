"use client";
import { useState } from "react";
import { calificarRecordar, guardarExamen, guardarRepasoBanco } from "@/app/acciones";
import { siguientesDelBanco, type Banco, type Examen as ExamenGuardado, type Ficha } from "@/lib/bitacora";
import { Examen } from "./Examen";
import { Recordar } from "./Recordar";

export type FinRepaso = { estado: "aprendiendo" | "hecho"; proximo: string };

/**
 * Un repaso de un tema:
 * - si el examen nunca se ha hecho, el repaso es el examen;
 * - si quedan preguntas de repaso sin ver, son las siguientes 3 (nunca las mismas dos veces);
 * - si no, el repaso a ciegas (con las preguntas que fallaste a la vista al revelar).
 * El modo y las preguntas se deciden al empezar y no cambian aunque el tema se recargue.
 */
export function Repasar({ id, titulo, ficha, examen, banco, nivel, anterior, forzarExamen = false, alGuardar, terminar, textoFinal }: {
  id: string;
  titulo: string;
  ficha: Ficha;
  examen: ExamenGuardado | null;
  banco: Banco | null;
  nivel: number;
  anterior?: string | null;
  forzarExamen?: boolean;
  /** El servidor ya guardó el repaso (para pintar el nuevo estado). */
  alGuardar: (r: FinRepaso) => void;
  terminar: () => void;
  textoFinal?: string;
}) {
  const [tanda] = useState(() => siguientesDelBanco(banco));
  const [modo] = useState<"examen" | "banco" | "recordar">(() =>
    examen && (forzarExamen || examen.intentos === 0) ? "examen" : tanda.length ? "banco" : "recordar",
  );

  if (modo === "examen" && examen)
    return (
      <Examen preguntas={examen.preguntas} terminar={terminar} textoFinal={textoFinal}
        enviar={async (respuestas) => {
          const r = await guardarExamen(id, respuestas);
          if (!r.ok) return r.error;
          alGuardar({ estado: r.estado, proximo: r.proximo });
          return { resultado: r.resultado, proximo: r.proximo };
        }} />
    );

  if (modo === "banco")
    return (
      <div className="space-y-3">
        <p className="kicker">🆕 {tanda.length === 1 ? "Una pregunta que nunca has visto" : `${tanda.length} preguntas que nunca has visto`}</p>
        <Examen preguntas={tanda} repaso terminar={terminar} textoFinal={textoFinal}
          enviar={async (respuestas) => {
            const r = await guardarRepasoBanco(id, respuestas);
            if (!r.ok) return r.error;
            alGuardar({ estado: r.estado, proximo: r.proximo });
            return { resultado: r.resultado, proximo: r.proximo };
          }} />
      </div>
    );

  const pendientes = examen ? examen.preguntas.filter((p) => examen.pendientes.includes(p.n)) : [];
  return (
    <div className="space-y-4">
      <p className="rounded-2xl bg-panel-2 px-3.5 py-2.5 text-xs text-suave">
        {banco ? "Ya respondiste todas las preguntas nuevas de este tema." : "Este tema todavía no tiene preguntas de repaso."}{" "}
        Hoy toca repaso a ciegas. Para que no sea siempre igual, pide preguntas nuevas desde el tema.
      </p>
      <Recordar titulo={titulo} ficha={ficha} pendientes={pendientes} nivel={nivel} anterior={anterior} terminar={terminar} textoFinal={textoFinal}
        enviar={async (nota, respuesta) => {
          const r = await calificarRecordar(id, nota, respuesta);
          if (!r.ok) return r.error;
          alGuardar({ estado: r.estado, proximo: r.proximo });
          return { proximo: r.proximo };
        }} />
    </div>
  );
}
