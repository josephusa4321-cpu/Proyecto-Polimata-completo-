"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { detalleNodo, guardarFicha, guardarNotasNodo } from "@/app/acciones";
import { diagramaDe, N_BANCO, POR_REPASO, promptBanco, promptEstudio, promptOtroExamen, sinVer, TAMANOS_EXAMEN, type DetalleTema } from "@/lib/bitacora";
import { cuando, diaDe, diasEntre, fechaCorta, hoy } from "@/lib/fechas";
import { FUERZA, type Conexion, type Estado, type Nodo } from "@/lib/universo";
import type { NodoVista } from "./ArbolVista";
import { copiar } from "./CopiarPrompt";
import { FichaVista } from "./FichaVista";
import { PegarFicha } from "./PegarFicha";
import { Repasar } from "./Repasar";

export type ArbolInfo = { titulo: string; icono: string | null };

const PILDORA: Record<Estado, { texto: string; clase: string }> = {
  pendiente: { texto: "Por estudiar", clase: "bg-[#fff0b3] text-texto" },
  aprendiendo: { texto: "Aprendiendo", clase: "bg-oro text-white" },
  hecho: { texto: "✓ Lo domino", clase: "bg-menta text-white" },
  saltado: { texto: "Saltado", clase: "bg-tenue text-white" },
};
const COLOR_CHIP: Record<Estado, string> = { pendiente: "bg-[#fff0b3]", aprendiendo: "bg-[#ffc8a8]", hecho: "bg-[#b9ecd0]", saltado: "bg-panel-2" };
const coma = (n: number) => String(n).replace(".", ",");

/** «pegarBanco»: pegar preguntas de repaso pedidas aparte. */
type Modo = "ver" | "pegar" | "pegarBanco" | "repasar" | "examen";

export function PanelNodo({ nodo, arbol, arboles, ruta, padre, hijos, resumen, conexiones, cerrar, abrir, cambiarEstado, fijarEstado }: {
  nodo: NodoVista;
  arbol: Nodo;
  arboles: Record<string, ArbolInfo>;
  ruta: string[];
  padre: NodoVista | null;
  hijos: NodoVista[];
  resumen: { total: number; hechos: number; aprendiendo: number } | null;
  conexiones: Conexion[];
  cerrar: () => void;
  abrir: (id: string) => void;
  /** Alterna un estado y lo guarda (Saltar). */
  cambiarEstado: (e: Estado) => void;
  /** Pinta un estado que el servidor ya guardó. */
  fijarEstado: (e: Estado) => void;
}) {
  const router = useRouter();
  const real = !nodo.bloque;
  const esRaiz = nodo.tipo === "arbol";
  const estudiable = real && !esRaiz;
  const conEstado = nodo.tipo === "tema" || nodo.tipo === "reto";
  const [detalle, setDetalle] = useState<DetalleTema | null>(null);
  const [modo, setModo] = useState<Modo>("ver");
  const [aviso, setAviso] = useState("");
  const [notas, setNotas] = useState(esRaiz ? arbol.notas ?? "" : "");
  const [notasGuardadas, setNotasGuardadas] = useState(esRaiz ? arbol.notas ?? "" : "");
  const [guardando, setGuardando] = useState<"" | "guardando" | "ok">("");
  const [tamano, setTamano] = useState(6);

  // Lo pesado (ficha, examen, agenda) se trae al abrir.
  useEffect(() => {
    if (!estudiable) return;
    let vivo = true;
    detalleNodo(nodo.id).then((d) => {
      if (!vivo || !d) return;
      setDetalle(d);
      setNotas(d.notas ?? "");
      setNotasGuardadas(d.notas ?? "");
    });
    return () => {
      vivo = false;
    };
  }, [nodo.id, estudiable]);

  async function recargar() {
    const d = await detalleNodo(nodo.id);
    if (d) setDetalle(d);
  }

  async function guardarNotas() {
    if (notas === notasGuardadas) return;
    setGuardando("guardando");
    const r = await guardarNotasNodo(nodo.id, notas);
    if (r.error) return setGuardando("");
    setNotasGuardadas(notas);
    setGuardando("ok");
    setTimeout(() => setGuardando(""), 1500);
  }

  function irA(otroId: string, otroArbol: string | null) {
    if (otroArbol === arbol.id) abrir(otroId);
    else if (otroArbol) router.push(`/estudio/arbol/${otroArbol}?n=${otroId}`);
  }

  const camino = ruta.join(" › ");
  const prompt = promptEstudio({ titulo: nodo.titulo, materia: arbol.titulo, camino, notas: detalle?.descripcion });
  const empezar = () => {
    if (conEstado && nodo.estado === "pendiente") cambiarEstado("aprendiendo");
  };
  const ficha = detalle?.ficha ?? null;
  const examen = detalle?.examen ?? null;
  const examenNuevo = !!examen && examen.intentos === 0;
  const banco = detalle?.banco ?? null;
  const quedan = sinVer(banco).length;
  // La última nota: la del examen o la del último repaso con preguntas nuevas, la más reciente.
  const ue = detalle?.ultimoExamen ?? null;
  const ub = detalle?.ultimoBanco ?? null;
  const ultimo = ub && (!ue || ub.created_at > ue.created_at)
    ? { ...ub, esExamen: false, que: "Último repaso" }
    : ue ? { ...ue, esExamen: true, que: "Último examen" } : null;
  const dias = detalle?.proximo ? diasEntre(hoy(), detalle.proximo) : null;
  const tocaHoy = dias !== null && dias <= 0;
  const descripcion = esRaiz ? arbol.descripcion : detalle?.descripcion;

  return (
    <>
      <div className="fixed inset-0 z-40 bg-texto/15" onClick={cerrar} />
      <aside role="dialog" aria-label={nodo.titulo}
        className="fixed inset-x-0 bottom-0 z-50 max-h-[88vh] overflow-y-auto rounded-t-[1.75rem] bg-panel p-5 shadow-[0_-20px_60px_-20px_rgb(17_19_24/0.4)] sm:inset-y-3 sm:left-auto sm:right-3 sm:max-h-none sm:w-[460px] sm:rounded-[1.75rem] sm:p-6"
        style={{ animation: "subir .25s cubic-bezier(.2,.7,.2,1) both" }}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {estudiable && conEstado && <span className={`rounded-full px-3 py-1 text-xs font-semibold ${PILDORA[nodo.estado].clase}`}>{PILDORA[nodo.estado].texto}</span>}
            {detalle?.proximo && dias !== null && (
              <span className={`text-xs ${tocaHoy ? "font-semibold text-oro" : "text-tenue"}`}>{tocaHoy ? "Repaso: hoy" : `Repaso ${cuando(detalle.proximo)}`}</span>
            )}
          </div>
          <button type="button" onClick={cerrar} className="grid size-8 shrink-0 place-items-center rounded-full bg-panel-2 text-suave hover:text-texto" aria-label="Cerrar">✕</button>
        </div>

        <p className="mt-4 text-[11px] text-tenue">{camino}</p>
        {padre && padre.id !== arbol.id && (
          <button type="button" onClick={() => abrir(padre.id)} className="text-xs font-medium text-tenue hover:text-oro">← {padre.titulo}</button>
        )}
        <h2 className="display mt-1 text-[1.7rem] leading-tight text-texto">{nodo.codigo && <span className="mr-2 font-mono text-base text-tenue">{nodo.codigo}</span>}{nodo.titulo}</h2>
        {!real ? (
          <p className="mt-3 text-sm text-suave">Bloque de {nodo.bloque!.hijos.length} temas seguidos ({nodo.bloque!.desde}–{nodo.bloque!.hasta}).</p>
        ) : estudiable && !detalle ? (
          <p className="mt-3 h-4 w-3/4 animate-pulse rounded bg-panel-2" />
        ) : (
          descripcion && modo === "ver" && <p className="mt-3 text-[15px] leading-relaxed text-suave">{descripcion}</p>
        )}

        {/* Repasar: la ficha queda oculta hasta revelar */}
        {estudiable && detalle && ficha && (modo === "repasar" || modo === "examen") && (
          <section className="mt-5">
            <div className="mb-3 flex items-center justify-between">
              <p className="kicker">{modo === "examen" || examenNuevo ? "Examen" : "Repaso"}</p>
              <button type="button" onClick={() => setModo("ver")} className="text-xs font-medium text-tenue hover:text-texto">Salir</button>
            </div>
            <Repasar id={nodo.id} titulo={nodo.titulo} ficha={ficha} examen={examen} banco={banco} nivel={detalle.nivel} anterior={detalle.ultimoRecordar?.respuesta}
              forzarExamen={modo === "examen"} alGuardar={(r) => fijarEstado(r.estado)}
              terminar={() => {
                setModo("ver");
                void recargar();
              }} />
          </section>
        )}

        {/* Pegar la respuesta de la IA (la ficha, un examen o preguntas de repaso) */}
        {estudiable && detalle && (modo === "pegar" || modo === "pegarBanco") && (
          <section className="mt-5">
            <PegarFicha key={modo} hayFicha={!!ficha} destino={modo === "pegarBanco" ? "banco" : undefined} cancelar={() => setModo("ver")}
              guardar={async (texto) => {
                const r = await guardarFicha(nodo.id, texto, modo === "pegarBanco" ? "banco" : undefined);
                if (!r.ok) return r.error;
                fijarEstado(r.estado as Estado);
                setAviso(
                  r.modo === "banco"
                    ? `${r.banco} ${r.banco === 1 ? "pregunta nueva" : "preguntas nuevas"} para tus repasos ✓`
                    : r.modo === "examen"
                      ? `Examen nuevo guardado: ${r.preguntas} preguntas.`
                      : "Ficha guardada en tu bitácora ✓",
                );
                setTimeout(() => setAviso(""), 4000);
                setModo("ver");
                await recargar();
                return null;
              }} />
          </section>
        )}

        {estudiable && detalle && modo === "ver" && (
          <>
            {aviso && <p className="mt-4 rounded-2xl bg-menta/10 px-3.5 py-2.5 text-sm font-medium text-menta">{aviso}</p>}
            {!ficha ? (
              <section className="mt-5 rounded-2xl border border-linea-2 p-4">
                <p className="text-sm font-semibold text-texto">Estudia este tema con tu IA</p>
                <ol className="mt-2 space-y-1.5 text-sm text-suave">
                  <li>1. Copia el prompt y pégalo en ChatGPT, Claude, Gemini o DeepSeek.</li>
                  <li>2. En la respuesta, toca «Copiar» en el bloque de código. No hace falta leerla allá.</li>
                  <li>3. Vuelve aquí y pégala: queda guardada en tu bitácora con su examen y sus preguntas de repaso.</li>
                </ol>
                <div className="mt-3 grid gap-2">
                  <BotonCopiar texto={prompt} etiqueta="Copiar prompt" principal alCopiar={empezar} />
                  <button type="button" onClick={() => setModo("pegar")} className="boton-fantasma w-full">Pegar respuesta de la IA</button>
                </div>
              </section>
            ) : (
              <>
                <section className="mt-5 rounded-2xl bg-panel-2 p-4">
                  <p className="text-sm font-semibold text-texto">
                    {tocaHoy ? "Te toca repasar" : detalle.proximo ? `Próximo repaso: ${cuando(detalle.proximo)}` : "Ponte a prueba"}
                  </p>
                  {examenNuevo ? (
                    <p className="mt-1 text-xs text-suave">Tu primer repaso es el examen de {examen!.preguntas.length} preguntas.</p>
                  ) : (
                    <>
                      {ultimo && (
                        <p className="mt-1 text-xs text-suave">
                          {ultimo.que}: {coma(Number(ultimo.puntaje))} de {ultimo.total}
                          {ultimo.falsas ? ` · ${ultimo.falsas} falsas seguridades` : ""}
                          {ultimo.esExamen && examen?.pendientes.length ? ` · ${examen.pendientes.length} por repasar` : ""}
                        </p>
                      )}
                      <p className="mt-1 text-xs text-suave">
                        {quedan
                          ? `🆕 ${quedan} ${quedan === 1 ? "pregunta nueva" : "preguntas nuevas"} para tus repasos`
                          : banco
                            ? "Ya respondiste todas las preguntas nuevas: pide más abajo para que el repaso no se repita."
                            : "Este tema aún no tiene preguntas nuevas: pídelas abajo para que el repaso no se repita."}
                      </p>
                    </>
                  )}
                  <button type="button" onClick={() => setModo("repasar")} className={`boton mt-3 w-full ${tocaHoy ? "latido" : ""}`}>
                    {examenNuevo
                      ? "Hacer el examen"
                      : quedan
                        ? `Repasar con ${Math.min(POR_REPASO, quedan)} ${quedan === 1 ? "pregunta nueva" : "preguntas nuevas"}`
                        : "Repasar sin mirar"}
                  </button>
                  {examen && !examenNuevo && (
                    <button type="button" onClick={() => setModo("examen")} className="mt-2 w-full text-xs font-medium text-tenue hover:text-texto">
                      Repetir el examen ({examen.preguntas.length} preguntas)
                    </button>
                  )}
                  {diagramaDe(ficha) && (
                    <Link href={`/estudio/ciegas/${nodo.id}`} className="boton-fantasma mt-2 w-full">🧩 Armar el diagrama</Link>
                  )}
                </section>

                <section className="mt-6">
                  <div className="mb-3 flex items-baseline justify-between gap-2">
                    <p className="kicker">Tu ficha</p>
                    {detalle.fichaEn && <p className="text-[11px] text-tenue">Guardada el {fechaCorta(diaDe(detalle.fichaEn))}</p>}
                  </div>
                  <FichaVista ficha={ficha} />
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button type="button" onClick={() => setModo("pegar")} className="boton-fantasma">Pegar otra versión</button>
                    <BotonCopiar texto={prompt} etiqueta="Copiar prompt" />
                  </div>
                  <div className="mt-4 rounded-2xl bg-panel-2 p-3.5">
                    <p className="text-sm font-semibold text-texto">Preguntas nuevas para tus repasos</p>
                    <p className="mt-0.5 text-[11px] text-tenue">
                      {quedan
                        ? `Te quedan ${quedan} sin ver. Cada repaso usa ${POR_REPASO} y ninguna se repite.`
                        : `Copia el prompt, pégalo en tu IA y trae aquí las ${N_BANCO} preguntas que te dé.`}
                    </p>
                    <div className="mt-3 grid gap-2">
                      <BotonCopiar texto={promptBanco({ titulo: nodo.titulo, camino, ficha, previas: [...(examen?.preguntas ?? []), ...(banco?.preguntas ?? [])] })}
                        etiqueta={`Copiar prompt de ${N_BANCO} preguntas`} principal={quedan < POR_REPASO} />
                      <button type="button" onClick={() => setModo("pegarBanco")} className="boton-fantasma w-full">Pegar las preguntas</button>
                    </div>
                  </div>
                  <div className="mt-4 rounded-2xl bg-panel-2 p-3.5">
                    <p className="text-sm font-semibold text-texto">Pedir otro examen</p>
                    <p className="mt-0.5 text-[11px] text-tenue">Elige cuántas preguntas, copia el prompt, pégalo en tu IA y trae aquí lo que te responda.</p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5" role="group" aria-label="Número de preguntas">
                      {TAMANOS_EXAMEN.map((n) => (
                        <button key={n} type="button" onClick={() => setTamano(n)} aria-pressed={tamano === n}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${tamano === n ? "bg-texto text-white" : "border border-linea-2 bg-panel text-suave hover:text-texto"}`}>
                          {n}
                        </button>
                      ))}
                      <input type="number" min={1} max={200} value={tamano} aria-label="Otro número de preguntas"
                        onChange={(e) => setTamano(Math.min(200, Math.max(1, Number(e.target.value) || 1)))}
                        className="w-16 rounded-full border border-linea-2 bg-panel px-2.5 py-1.5 text-center text-xs text-texto outline-none focus:border-texto/40" />
                    </div>
                    <div className="mt-3">
                      <BotonCopiar texto={promptOtroExamen({ titulo: nodo.titulo, camino, ficha, previas: examen?.preguntas ?? [], preguntas: tamano })}
                        etiqueta={`Copiar examen de ${tamano} ${tamano === 1 ? "pregunta" : "preguntas"}`} />
                    </div>
                    {tamano > 30 && <p className="mt-2 text-[11px] text-tenue">Con muchas preguntas la IA a veces corta la respuesta. Si llegan menos, la app guarda las que vengan completas.</p>}
                  </div>
                </section>
              </>
            )}
          </>
        )}

        {modo === "ver" && (
          <>
            {resumen && resumen.total > 0 && hijos.length > 0 && (
              <div className="mt-5 rounded-2xl bg-panel-2 p-3">
                <div className="flex justify-between text-xs"><span className="font-semibold text-texto">Dentro de esta rama</span><span className="cifra text-suave">{resumen.hechos}/{resumen.total} dominados</span></div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-panel-3"><div className="h-full bg-menta" style={{ width: `${(resumen.hechos / resumen.total) * 100}%` }} /></div>
              </div>
            )}

            {/* Mis notas */}
            {real && (!estudiable || detalle) && (
              <section className="mt-5">
                <p className="etiqueta flex justify-between"><span>Mis notas</span><span className="normal-case">{guardando === "guardando" ? "Guardando…" : guardando === "ok" ? "✓ Guardado" : ""}</span></p>
                <textarea value={notas} onChange={(e) => setNotas(e.target.value)} onBlur={guardarNotas} rows={3}
                  placeholder="Tus dudas, ejemplos propios, lo que conectaste…" className="campo" />
              </section>
            )}

            {/* Lo que cuelga */}
            {hijos.length > 0 && (
              <section className="mt-5">
                <p className="etiqueta">{esRaiz ? "Ramas de este árbol" : "Lo que cuelga de aquí"} · {hijos.length}</p>
                <ul className="max-h-72 space-y-0.5 overflow-y-auto">
                  {hijos.map((h) => (
                    <li key={h.id}>
                      <button type="button" onClick={() => abrir(h.id)} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-sm hover:bg-panel-2">
                        <span className={`size-3 shrink-0 rounded-sm border-2 border-texto ${h.bloque ? "border-dashed bg-panel" : COLOR_CHIP[h.estado]}`} />
                        <span className={`flex-1 ${h.estado === "hecho" ? "text-tenue line-through" : "text-texto"}`}>{h.titulo}</span>
                        <span className="text-tenue">›</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Conexiones (solo lectura) */}
            {real && conexiones.length > 0 && <Conexiones nodo={nodo} arbol={arbol} arboles={arboles} conexiones={conexiones} irA={irA} />}

            {estudiable && conEstado && (
              <button type="button" onClick={() => cambiarEstado("saltado")} className="mt-6 text-xs font-medium text-tenue hover:text-texto">
                {nodo.estado === "saltado" ? "Ya no saltar este tema" : "Saltar este tema (no cuenta para el avance)"}
              </button>
            )}
          </>
        )}
      </aside>
    </>
  );
}

function BotonCopiar({ texto, etiqueta, principal = false, alCopiar }: { texto: string; etiqueta: string; principal?: boolean; alCopiar?: () => void }) {
  const [ok, setOk] = useState<boolean | null>(null);
  const clase = principal
    ? ok
      ? "inline-flex w-full items-center justify-center rounded-full bg-menta px-5 py-2.5 text-sm font-semibold text-white"
      : "boton w-full"
    : "boton-fantasma";
  return (
    <button type="button" className={clase}
      onClick={async () => {
        const r = await copiar(texto);
        setOk(r);
        if (r) alCopiar?.();
        setTimeout(() => setOk(null), 2500);
      }}>
      {ok === true ? "✓ Copiado · pégalo en tu IA" : ok === false ? "No se pudo copiar" : etiqueta}
    </button>
  );
}

function Conexiones({ nodo, arbol, arboles, conexiones, irA }: {
  nodo: NodoVista;
  arbol: Nodo;
  arboles: Record<string, ArbolInfo>;
  conexiones: Conexion[];
  irA: (id: string, arbolId: string | null) => void;
}) {
  return (
    <section className="mt-5">
      <p className="etiqueta">Conexiones · {conexiones.length}</p>
      <ul className="space-y-1">
        {conexiones.map((c) => {
          const salgo = c.desde_id === nodo.id;
          const otro = salgo ? { id: c.hacia_id, titulo: c.hacia_titulo, arbol: c.hacia_arbol_id } : { id: c.desde_id, titulo: c.desde_titulo, arbol: c.desde_arbol_id };
          const etiqueta = c.tipo === "prerequisito" ? (salgo ? "Es requisito de" : "Necesita") : "Se relaciona con";
          const fuera = otro.arbol && otro.arbol !== arbol.id ? arboles[otro.arbol] : null;
          return (
            <li key={c.id}>
              <button type="button" onClick={() => irA(otro.id, otro.arbol)} className="flex w-full items-start gap-2 rounded-xl border border-linea px-3 py-2 text-left">
                <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: c.tipo === "prerequisito" ? "#959aa5" : FUERZA[c.fuerza ?? "medio"].color }} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[11px] text-tenue">{etiqueta}{c.tipo === "relacion" && c.fuerza ? ` · ${FUERZA[c.fuerza].texto}` : ""}{fuera ? ` · en ${fuera.icono ?? ""} ${fuera.titulo}` : ""}</span>
                  <span className="block text-sm text-texto hover:text-oro">{otro.titulo} {fuera ? "↗" : ""}</span>
                  {c.nota && <span className="mt-0.5 block text-xs text-suave">{c.nota}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
