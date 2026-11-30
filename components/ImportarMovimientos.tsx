"use client";
import { useActionState, useMemo, useState } from "react";
import { importarMovimientos } from "@/app/acciones";
import { leerMovimientos } from "@/lib/importar";
import { CopiarPrompt } from "./CopiarPrompt";
import { Icono } from "./Iconos";

type Estado = { error?: string; ok?: { guardados: number; repetidos: number; conError: number } } | undefined;

const COLOR = { gasto: "text-coral", ingreso: "text-menta", transferencia: "text-cielo", reverso: "text-suave" };
const SIGNO = { gasto: "−", ingreso: "+", transferencia: "→", reverso: "↺" };
const pesos = (n: number) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);

export function ImportarMovimientos({ prompt }: { prompt: string }) {
  const [texto, setTexto] = useState("");
  const lectura = useMemo(() => leerMovimientos(texto), [texto]);
  const [estado, accion, pendiente] = useActionState<Estado, FormData>(async (prev, fd) => {
    const r = await importarMovimientos(prev, fd);
    if (r.ok) setTexto("");
    return r;
  }, undefined);

  const gastos = lectura.movimientos.filter((m) => m.tipo === "gasto").reduce((s, m) => s + m.monto, 0);
  const ingresos = lectura.movimientos.filter((m) => m.tipo === "ingreso").reduce((s, m) => s + m.monto, 0);

  return (
    <div className="space-y-5">
      <ol className="space-y-4">
        <li className="flex gap-3">
          <span className="cifra grid size-7 shrink-0 place-items-center rounded-full bg-oro text-xs font-semibold text-tinta">1</span>
          <div className="flex-1 space-y-2">
            <p className="text-sm text-texto">Copia el prompt y pégalo en tu IA <span className="text-tenue">(ChatGPT, Gemini, Claude…)</span> junto con tus pantallazos.</p>
            <CopiarPrompt texto={prompt} etiqueta="Copiar prompt de pantallazos" icono="camara" />
          </div>
        </li>
        <li className="flex gap-3">
          <span className="cifra grid size-7 shrink-0 place-items-center rounded-full bg-oro text-xs font-semibold text-tinta">2</span>
          <form action={accion} className="flex-1 space-y-3">
            <p className="text-sm text-texto">Pega aquí lo que te respondió. Antes de guardar ves qué entendí.</p>
            <textarea
              name="texto" value={texto} onChange={(e) => setTexto(e.target.value)} rows={5}
              className="campo cifra text-xs leading-relaxed"
              placeholder={"MOVIMIENTOS\n2026-11-05 | gasto | 17540 | Tienda D1 | Alimentación | Supermercado | Nu\nFIN"}
              aria-label="Respuesta de la IA"
            />

            {lectura.movimientos.length > 0 && (
              <div className="overflow-hidden rounded-2xl border border-linea">
                <div className="flex items-center justify-between bg-panel-2 px-3 py-2 text-xs">
                  <span className="font-semibold text-texto">{lectura.movimientos.length} movimientos</span>
                  <span className="cifra text-tenue">
                    {ingresos > 0 && <span className="text-menta">+{pesos(ingresos)} </span>}
                    {gastos > 0 && <span className="text-coral">−{pesos(gastos)}</span>}
                  </span>
                </div>
                <ul className="max-h-64 divide-y divide-linea overflow-y-auto text-sm">
                  {lectura.movimientos.map((m, i) => (
                    <li key={i} className="flex items-center gap-3 px-3 py-2">
                      <span className="cifra w-12 shrink-0 text-[11px] text-tenue">{m.fecha.slice(5).split("-").reverse().join("/")}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-texto">{m.concepto}</span>
                        <span className="block truncate text-[11px] text-tenue">{m.categoria}{m.subcategoria ? ` · ${m.subcategoria}` : ""}{m.comentario ? ` · ${m.comentario}` : ""}</span>
                      </span>
                      <span className={`cifra shrink-0 text-sm ${COLOR[m.tipo]}`}>{SIGNO[m.tipo]}{pesos(m.monto)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {lectura.errores.length > 0 && (
              <div className="rounded-2xl border border-coral/30 bg-coral/5 p-3 text-xs text-coral">
                <p className="mb-1 font-semibold">{lectura.errores.length} líneas no las entendí (no se guardan):</p>
                <ul className="space-y-0.5">{lectura.errores.slice(0, 5).map((e) => <li key={e.linea} className="truncate">L{e.linea}: {e.motivo} — <span className="cifra opacity-70">{e.texto}</span></li>)}</ul>
              </div>
            )}

            {estado?.error && <p className="text-sm text-coral">{estado.error}</p>}
            {estado?.ok && (
              <p className="rounded-2xl bg-menta/10 px-3 py-2 text-sm text-menta">
                ✓ Guardé {estado.ok.guardados} {estado.ok.guardados === 1 ? "movimiento" : "movimientos"}
                {estado.ok.repetidos > 0 && <span className="text-suave"> · {estado.ok.repetidos} ya estaban y los omití</span>}
              </p>
            )}
            <button className="boton w-full py-3" disabled={pendiente || lectura.movimientos.length === 0}>
              {pendiente ? "Guardando…" : lectura.movimientos.length ? <>Guardar {lectura.movimientos.length} movimientos <Icono nombre="flecha" className="size-4" /></> : "Pega primero la respuesta"}
            </button>
          </form>
        </li>
      </ol>
    </div>
  );
}
