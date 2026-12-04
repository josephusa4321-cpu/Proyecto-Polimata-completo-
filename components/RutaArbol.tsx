"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Estado } from "@/lib/universo";
import type { NodoLigero } from "./ArbolVista";

/*
 * Hoja de ruta en zigzag (al estilo roadmap.sh): cada rama del árbol es un bloque con sus temas
 * colgando, y el camino recorre los bloques en orden: de izquierda a derecha, gira y vuelve de
 * derecha a izquierda. Se dibuja con HTML normal (sin lienzo), así que se lee bajando la página.
 */

type Tema = { n: NodoLigero; nivel: number };
type Bloque = { clave: string; nodo: NodoLigero | null; titulo: string; parte: string | null; temas: Tema[]; total: number; hechos: number; saltados: number };
type Paso = { tipo: "bloque"; b: Bloque } | { tipo: "meta" };
type Lado = "der" | "izq" | null;

const MAX_BLOQUE = 16; // con más temas que esto, el bloque se parte en trozos
const OBJETIVO = 13; // tamaño aproximado de cada trozo

/** 2 columnas en el celular y 3 desde pantallas medianas. El ancho del conector es igual al hueco entre columnas. */
const DISENO = {
  2: { cols: "grid-cols-2", hueco: "gap-x-4", conector: "w-4", borde: "px-5", vuelta: { der: "right-1", izq: "left-1" }, flecha: false, limite: 4, nodo: "text-[12.5px]", tema: "text-[11.5px]" },
  3: { cols: "grid-cols-3", hueco: "gap-x-10", conector: "w-10", borde: "px-6", vuelta: { der: "right-2", izq: "left-2" }, flecha: true, limite: 6, nodo: "text-[13.5px]", tema: "text-[12.5px]" },
} as const;
type Diseno = (typeof DISENO)[keyof typeof DISENO];

const ESTILO: Record<Estado, string> = {
  pendiente: "text-texto",
  aprendiendo: "bg-[#ffc8a8] text-texto",
  hecho: "bg-[#b9ecd0] text-texto/75",
  saltado: "bg-panel-2 text-tenue line-through opacity-60",
};

const cuenta = (n: NodoLigero) => n.tipo === "tema" || n.tipo === "reto";

/** Reparte una lista de temas en trozos parejos, sin separar un tema de los subtemas que cuelgan de él. */
function partir(unidades: Tema[][]): Tema[][] {
  const total = unidades.reduce((s, u) => s + u.length, 0);
  if (total <= MAX_BLOQUE) return [unidades.flat()];
  const meta = Math.ceil(total / Math.ceil(total / OBJETIVO));
  const partes: Tema[][] = [];
  let actual: Tema[] = [];
  for (const u of unidades) {
    actual.push(...u);
    if (actual.length >= meta) { partes.push(actual); actual = []; }
  }
  if (actual.length) {
    if (actual.length < 4 && partes.length) partes[partes.length - 1].push(...actual); // un resto muy corto se une al anterior
    else partes.push(actual);
  }
  return partes;
}

function estructurar(arbolId: string, nodos: NodoLigero[]) {
  const hijos = new Map<string, NodoLigero[]>();
  for (const n of nodos) {
    if (!n.padre_id || n.id === arbolId) continue;
    const lista = hijos.get(n.padre_id);
    if (lista) lista.push(n); else hijos.set(n.padre_id, [n]);
  }
  for (const lista of hijos.values()) lista.sort((a, b) => a.orden - b.orden);
  // Un tema con todo lo que cuelga de él, aplanado en orden y con su nivel de sangría.
  const unidad = (n: NodoLigero, nivel: number): Tema[] =>
    [{ n, nivel }, ...(nivel > 10 ? [] : (hijos.get(n.id) ?? []).flatMap((h) => unidad(h, nivel + 1)))];

  const bloques: Bloque[] = [];
  const agregar = (clave: string, nodo: NodoLigero | null, titulo: string, parte: string | null, temas: Tema[]) => {
    let total = 0, hechos = 0, saltados = 0;
    for (const { n } of temas) {
      if (!cuenta(n)) continue;
      total++;
      if (n.estado === "hecho") hechos++;
      else if (n.estado === "saltado") saltados++;
    }
    bloques.push({ clave, nodo, titulo, parte, temas, total, hechos, saltados });
  };

  // Temas sueltos colgando directo del árbol (catálogos como Sesgos o Falacias): se agrupan en bloques numerados.
  let sueltos: Tema[][] = [];
  let numerados = 0;
  const vaciar = () => {
    for (const temas of partir(sueltos)) {
      if (!temas.length) continue;
      const titulo = temas.length === 1 ? `Tema ${numerados + 1}` : `Temas ${numerados + 1}–${numerados + temas.length}`;
      agregar(`sueltos:${temas[0].n.id}`, null, titulo, null, temas);
      numerados += temas.length;
    }
    sueltos = [];
  };

  for (const h of hijos.get(arbolId) ?? []) {
    if (h.tipo !== "seccion") { sueltos.push(unidad(h, 0)); continue; }
    vaciar();
    const partes = partir((hijos.get(h.id) ?? []).map((x) => unidad(x, 0)));
    partes.forEach((temas, i) => agregar(`${h.id}:${i}`, h, h.titulo, partes.length > 1 ? `${i + 1}/${partes.length}` : null, temas));
  }
  vaciar();

  const bloqueDe = new Map<string, string>();
  for (const b of bloques) {
    if (b.nodo && !bloqueDe.has(b.nodo.id)) bloqueDe.set(b.nodo.id, b.clave);
    for (const { n } of b.temas) bloqueDe.set(n.id, b.clave);
  }
  // El siguiente paso de la ruta: el primer tema que no está dominado ni saltado.
  const siguiente = bloques.flatMap((b) => b.temas).find(({ n }) => cuenta(n) && (n.estado === "pendiente" || n.estado === "aprendiendo"))?.n ?? null;
  return { bloques, bloqueDe, siguiente };
}

export function RutaArbol({ arbol, nodos, color, externas, abierto, foco, todoAbierto, abrir, irA }: {
  arbol: { id: string; titulo: string; icono: string | null };
  nodos: NodoLigero[];
  color: string;
  externas: Map<string, number>;
  abierto: string | null;
  /** Nodo al que hay que llevar la vista (búsqueda, enlace directo); `n` cambia en cada pedido. */
  foco: { id: string; n: number } | null;
  todoAbierto: boolean;
  abrir: (id: string) => void;
  irA: (id: string) => void;
}) {
  const { bloques, bloqueDe, siguiente } = useMemo(() => estructurar(arbol.id, nodos), [arbol.id, nodos]);
  const raiz = useRef<HTMLElement>(null);

  // Al entrar, el bloque donde va el siguiente tema se muestra completo.
  const [desplegados, setDesplegados] = useState<Set<string>>(() => {
    const clave = siguiente ? bloqueDe.get(siguiente.id) : undefined;
    return new Set(clave ? [clave] : []);
  });
  // El bloque del nodo buscado se abre solo, hasta que lo cierres a mano.
  const [soltado, setSoltado] = useState<number | null>(null);
  const forzado = foco && foco.n !== soltado ? bloqueDe.get(foco.id) : undefined;
  const expandido = (clave: string) => todoAbierto || desplegados.has(clave) || clave === forzado;
  const alternar = (clave: string) => {
    if (expandido(clave)) {
      setDesplegados((s) => { const x = new Set(s); x.delete(clave); return x; });
      if (clave === forzado && foco) setSoltado(foco.n);
    } else {
      setDesplegados((s) => new Set(s).add(clave));
    }
  };

  // Llevar la página hasta el nodo pedido (la copia visible: hay una por diseño, celular y escritorio).
  useEffect(() => {
    if (!foco) return;
    const visibles = [...(raiz.current?.querySelectorAll<HTMLElement>(`[data-nodo="${foco.id}"]`) ?? [])];
    visibles.find((el) => el.offsetParent !== null)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [foco]);

  const suma = bloques.reduce((s, b) => ({ total: s.total + b.total, hechos: s.hechos + b.hechos, saltados: s.saltados + b.saltados }), { total: 0, hechos: 0, saltados: 0 });
  const pct = suma.total - suma.saltados > 0 ? Math.round((suma.hechos / (suma.total - suma.saltados)) * 100) : 0;
  const pasos: Paso[] = [...bloques.map((b) => ({ tipo: "bloque" as const, b })), { tipo: "meta" }];

  /* ---------- Piezas ---------- */
  const conector = (d: Diseno, lado: Lado) =>
    lado && (
      <div aria-hidden className={`pointer-events-none absolute top-[31px] h-0 border-t-2 [border-color:var(--ruta)] ${d.conector} ${lado === "der" ? "left-full" : "right-full"}`}>
        {d.flecha && (
          <svg viewBox="0 0 10 10" width="10" height="10" className="absolute left-1/2 top-[-6px] -translate-x-1/2 [color:var(--ruta)]">
            <path d={lado === "der" ? "M3 1l4 4-4 4" : "M7 1 3 5l4 4"} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
    );

  const chip = ({ n, nivel }: Tema, d: Diseno) => {
    const ext = externas.get(n.id) ?? 0;
    const esSiguiente = n.id === siguiente?.id;
    const fondo = n.estado !== "pendiente" ? "" : n.tipo === "reto" ? "bg-[#ece3ff]" : nivel > 0 ? "bg-[#fff7d1]" : "bg-[#fff0b3]";
    return (
      <li key={n.id} style={nivel > 0 ? { marginLeft: Math.min(nivel, 3) * 10 } : undefined}>
        <button type="button" data-nodo={n.id} onClick={() => abrir(n.id)} title={esSiguiente ? "Siguiente paso de la ruta" : undefined}
          className={`block w-full rounded-md border-[1.5px] border-texto/80 px-2 py-1 text-left leading-snug transition hover:-translate-y-px hover:shadow-[2px_2px_0_#15171c] ${d.tema} ${ESTILO[n.estado]} ${fondo} ${
            abierto === n.id ? "ring-2 ring-oro ring-offset-1" : ""} ${esSiguiente ? "latido" : ""}`}>
          {n.estado === "hecho" && <span className="font-bold text-menta">✓ </span>}
          {n.estado === "aprendiendo" && <span className="text-oro">● </span>}
          {n.titulo}
          {ext > 0 && <span className="ml-1 whitespace-nowrap text-[10px] font-bold text-suave">🔗{ext}</span>}
        </button>
      </li>
    );
  };

  const bloque = (b: Bloque, d: Diseno, lado: Lado) => {
    const abiertoB = expandido(b.clave);
    const corto = b.temas.length <= d.limite + 1; // no vale la pena esconder uno solo
    const vistos = abiertoB || corto ? b.temas : b.temas.slice(0, d.limite);
    const ocultos = b.temas.length - vistos.length;
    const completo = b.hechos > 0 && b.hechos + b.saltados === b.total;
    const ext = b.nodo ? externas.get(b.nodo.id) ?? 0 : 0;
    return (
      <>
        <div className="relative h-16">
          <button type="button" data-nodo={b.nodo?.id} onClick={() => (b.nodo ? abrir(b.nodo.id) : alternar(b.clave))}
            className={`flex h-full w-full items-center justify-center rounded-lg border-2 border-texto px-2.5 text-center font-semibold leading-tight text-texto shadow-[2px_2px_0_#15171c] transition hover:-translate-y-0.5 hover:shadow-[3px_4px_0_#15171c] ${d.nodo} ${
              completo ? "bg-[#b9ecd0]" : b.nodo ? "bg-[#ffe14d]" : "bg-[#ffeb8a]"} ${b.nodo && abierto === b.nodo.id ? "ring-4 ring-oro/40" : ""}`}>
            <span className="line-clamp-3">{b.titulo}</span>
          </button>
          {b.total > 0 && (
            <span className="pointer-events-none absolute -right-2 -top-2.5 rounded-full border-2 border-texto bg-white px-1.5 text-[10px] font-bold leading-4 text-texto">
              {completo ? "✓ " : ""}{b.hechos}/{b.total}
            </span>
          )}
          {ext > 0 && <span className="pointer-events-none absolute -left-2 -top-2.5 rounded-full border-2 border-texto bg-white px-1 text-[10px] font-bold leading-4 text-texto">🔗{ext}</span>}
          {b.parte && <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-texto px-1.5 text-[9px] font-bold leading-4 text-white">parte {b.parte}</span>}
          {conector(d, lado)}
        </div>
        {b.temas.length > 0 && (
          <ul className="ml-4 space-y-1 border-l-2 border-dotted pb-1 pl-2.5 pt-2.5 [border-color:color-mix(in_srgb,var(--ruta)_65%,transparent)]">
            {vistos.map((t) => chip(t, d))}
            {ocultos > 0 && (
              <li>
                <button type="button" onClick={() => alternar(b.clave)} aria-expanded={false}
                  className={`w-full rounded-md border-[1.5px] border-dashed border-texto/40 px-2 py-1 text-left font-semibold text-suave transition hover:border-texto hover:text-texto ${d.tema}`}>
                  + {ocultos} más
                </button>
              </li>
            )}
            {!corto && abiertoB && !todoAbierto && (
              <li>
                <button type="button" onClick={() => alternar(b.clave)} aria-expanded
                  className={`px-2 py-0.5 text-left font-semibold text-tenue hover:text-texto ${d.tema}`}>
                  − Ver menos
                </button>
              </li>
            )}
          </ul>
        )}
      </>
    );
  };

  const meta = (d: Diseno) => (
    <div className="relative h-16">
      <div className={`flex h-full w-full flex-col items-center justify-center rounded-lg border-2 border-texto text-center leading-tight text-white shadow-[2px_2px_0_#15171c] ${pct === 100 ? "bg-menta" : "bg-texto"}`}>
        <span className={`font-semibold ${d.nodo}`}>🏁 Meta</span>
        <span className="text-[11px] text-white/70">{pct}% dominado</span>
      </div>
    </div>
  );

  /** El camino completo para un número de columnas: inicio arriba a la izquierda y luego filas en serpentina. */
  const camino = (columnas: 2 | 3) => {
    const d = DISENO[columnas];
    const filas: Paso[][] = [];
    for (let i = 0; i < pasos.length; i += columnas) filas.push(pasos.slice(i, i + columnas));
    return (
      <>
        <div className={`grid ${d.cols} ${d.hueco} ${d.borde}`}>
          <div className="flex flex-col items-center">
            <button type="button" data-nodo={arbol.id} onClick={() => abrir(arbol.id)}
              className={`flex h-16 w-full items-center justify-center rounded-xl bg-texto px-3 text-center font-bold leading-tight text-white shadow-[3px_3px_0_rgb(17_19_24/0.35)] ${d.nodo} ${abierto === arbol.id ? "ring-4 ring-oro/40" : ""}`}>
              <span className="line-clamp-3">{arbol.icono} {arbol.titulo}</span>
            </button>
            <div aria-hidden className="h-6 w-0 border-l-2 [border-color:var(--ruta)]" />
          </div>
        </div>
        {filas.map((fila, r) => {
          const ida = r % 2 === 0; // las filas pares van a la derecha; las impares vuelven
          const otra = r < filas.length - 1;
          return (
            <div key={r} className={`relative grid ${d.cols} ${d.hueco} ${d.borde} ${otra ? "pb-9" : ""}`}>
              {fila.map((paso, j) => {
                const lado: Lado = j < fila.length - 1 ? (ida ? "der" : "izq") : null;
                return (
                  <div key={paso.tipo === "meta" ? "meta" : paso.b.clave} className="relative min-w-0" style={{ gridColumnStart: ida ? j + 1 : columnas - j, gridRowStart: 1 }}>
                    {paso.tipo === "meta" ? meta(d) : bloque(paso.b, d, lado)}
                  </div>
                );
              })}
              {/* La vuelta en U que baja a la fila siguiente, por el lado donde termina esta. */}
              {otra && (
                <div aria-hidden className={`pointer-events-none absolute bottom-[-33px] top-[31px] w-4 border-2 [border-color:var(--ruta)] ${
                  ida ? `${d.vuelta.der} rounded-r-2xl border-l-0` : `${d.vuelta.izq} rounded-l-2xl border-r-0`}`} />
              )}
            </div>
          );
        })}
      </>
    );
  };

  return (
    <section ref={raiz} aria-label={`Hoja de ruta de ${arbol.titulo}`}
      className="rounded-[1.75rem] bg-panel py-6 shadow-[0_1px_2px_rgb(17_19_24/0.04),0_8px_24px_-12px_rgb(17_19_24/0.08)] sm:py-8"
      style={{ "--ruta": color, backgroundImage: "radial-gradient(rgb(17 19 24 / 0.07) 1px, transparent 1px)", backgroundSize: "18px 18px" } as CSSProperties}>
      {siguiente && (
        <div className="mb-6 flex justify-center px-4">
          <button type="button" onClick={() => irA(siguiente.id)}
            className="inline-flex max-w-full items-center gap-2 rounded-full bg-texto px-4 py-2 text-xs font-semibold text-white shadow-[0_6px_20px_-10px_rgb(17_19_24/0.5)] transition hover:bg-texto/85">
            <span className="shrink-0 text-oro-2">▶</span>
            <span className="truncate">Continúa con: {siguiente.titulo}</span>
          </button>
        </div>
      )}
      <div className="md:hidden">{camino(2)}</div>
      <div className="mx-auto hidden max-w-[980px] md:block">{camino(3)}</div>
    </section>
  );
}
