"use client";
import { useState } from "react";
import { calificarRecordar, guardarExamen } from "@/app/acciones";
import type { Examen as ExamenGuardado, Ficha } from "@/lib/bitacora";
import { Examen } from "./Examen";
import { Recordar } from "./Recordar";

export type FinRepaso = { estado: "aprendiendo" | "hecho"; proximo: string };

/**
 * Un repaso de un tema. Si el examen nunca se ha hecho, el repaso es el examen;
 * si no, es el repaso a ciegas (con las preguntas que fallaste a la vista al revelar).
 * El modo se decide al empezar y no cambia aunque el tema se recargue.
 */
export function Repasar({ id, titulo, ficha, examen, nivel, anterior, forzarExamen = false, alGuardar, terminar, textoFinal }: {
  id: string;
  titulo: string;
  ficha: Ficha;
  examen: ExamenGuardado | null;
  nivel: number;
  anterior?: string | null;
  forzarExamen?: boolean;
  /** El servidor ya guardó el repaso (para pintar el nuevo estado). */
  alGuardar: (r: FinRepaso) => void;
  terminar: () => void;
  textoFinal?: string;
}) {
  const [conExamen] = useState(() => !!examen && (forzarExamen || examen.intentos === 0));

  if (conExamen && examen)
    return (
      <Examen preguntas={examen.preguntas} terminar={terminar} textoFinal={textoFinal}
        enviar={async (respuestas) => {
          const r = await guardarExamen(id, respuestas);
          if (!r.ok) return r.error;
          alGuardar({ estado: r.estado, proximo: r.proximo });
          return { resultado: r.resultado, proximo: r.proximo };
        }} />
    );

  const pendientes = examen ? examen.preguntas.filter((p) => examen.pendientes.includes(p.n)) : [];
  return (
    <Recordar titulo={titulo} ficha={ficha} pendientes={pendientes} nivel={nivel} anterior={anterior} terminar={terminar} textoFinal={textoFinal}
      enviar={async (nota, respuesta) => {
        const r = await calificarRecordar(id, nota, respuesta);
        if (!r.ok) return r.error;
        alGuardar({ estado: r.estado, proximo: r.proximo });
        return { proximo: r.proximo };
      }} />
  );
}
