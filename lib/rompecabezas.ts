/**
 * El diagrama a ciegas y su rompecabezas: la app saca el texto de cada caja, lo revuelve
 * y tú lo pones otra vez en su sitio. Aquí está lo que no depende de React: preparar el
 * código Mermaid, leer las cajas del dibujo y escribir en ellas.
 */

/** Texto comparable: sin tildes, mayúsculas ni espacios de más. */
export const norma = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/** El texto de una caja tal como se lee: sin saltos <br>, códigos de Mermaid ni marcas. */
export const limpiar = (s: string) =>
  s.replace(/<br\s*\/?>/gi, " ").replace(/#quot;/g, '"').replace(/#35;/g, "#").replace(/`|\*\*/g, "").replace(/\s+/g, " ").trim();

/* ------------------------------------------------------------------ */
/* Cajas del mismo tamaño                                              */
/* ------------------------------------------------------------------ */

/** Líneas del flujo que no definen cajas, o cuyas cajas son títulos que quedan a la vista. */
const SIN_CAJAS = /^\s*(flowchart|graph|subgraph|end\b|direction\b|%%|classDef\b|class\b|style\b|linkStyle\b|click\b)/;

/**
 * Una caja con texto entre comillas: A["…"], A("…"), A(["…"]), A[["…"]], A(("…"))…
 * El id va después de un separador (inicio, espacio, flecha, &, |) para no partir ids con guion.
 * Los rombos, A{"¿…?"}, no entran: su forma ya dice qué pieza va adentro.
 */
const CAJA = /(?<=^|[\s>&|;])([\p{L}\p{N}_]+)(\(\(\(|\(\[|\[\[|\[\(|\(\(|\{\{|\[\/|\[\\|>|\[|\()"([^"]*)"/gu;

export type Igualado = { codigo: string; reales: Map<string, string>; molde: string };

/**
 * En el rompecabezas todas las cajas de un flujo deben medir lo mismo: si no, el tamaño
 * delata qué pieza va en cada una. Pone en cada caja el texto más largo del diagrama
 * (después se tapa) y guarda el texto real de cada una, por su id.
 * Devuelve null si no es un diagrama de flujo o no encontró cajas que igualar.
 */
export function igualar(codigo: string): Igualado | null {
  const lineas = codigo.trim().split("\n");
  const cabeza = lineas.find((l) => l.trim() && !l.trim().startsWith("%%")) ?? "";
  if (!/^\s*(flowchart|graph)\b/.test(cabeza)) return null;
  const reales = new Map<string, string>();
  for (const l of lineas) if (!SIN_CAJAS.test(l)) for (const m of l.matchAll(CAJA)) reales.set(m[1], limpiar(m[3]));
  if (reales.size < 2) return null;
  let molde = "";
  for (const l of lineas) if (!SIN_CAJAS.test(l)) for (const m of l.matchAll(CAJA)) if (m[3].length > molde.length) molde = m[3];
  const nuevo = lineas
    .map((l) => (SIN_CAJAS.test(l) ? l : l.replace(CAJA, (_t, id: string, abre: string) => `${id}${abre}"${molde}"`)))
    .join("\n");
  return { codigo: nuevo, reales, molde: limpiar(molde) };
}

/* ------------------------------------------------------------------ */
/* Flechas en blanco                                                   */
/* ------------------------------------------------------------------ */

/** La palabra sobre una flecha: -->|"provoca"| o -->|provoca|. */
const FLECHA = /\|(?:"([^"]*)"|([^|"\n]+))\|/g;

export type Flechas = { codigo: string; reales: string[]; molde: string };

/**
 * Para completar las flechas: todas sus palabras pasan a medir lo mismo (la más larga), para
 * que el tamaño no delate cuál va en cada una. Guarda las reales en el orden del código, que
 * es el orden en que Mermaid las dibuja. Devuelve null si no es un flujo o tiene menos de 2.
 */
export function igualarFlechas(codigo: string): Flechas | null {
  const lineas = codigo.trim().split("\n");
  const cabeza = lineas.find((l) => l.trim() && !l.trim().startsWith("%%")) ?? "";
  if (!/^\s*(flowchart|graph)\b/.test(cabeza)) return null;
  const reales: string[] = [];
  let molde = "";
  for (const l of lineas)
    if (!SIN_CAJAS.test(l))
      for (const m of l.matchAll(FLECHA)) {
        const x = (m[1] ?? m[2] ?? "").trim();
        reales.push(limpiar(x));
        if (x.length > molde.length) molde = x;
      }
  if (reales.length < 2 || !molde) return null;
  const nuevo = lineas.map((l) => (SIN_CAJAS.test(l) ? l : l.replace(FLECHA, `|"${molde}"|`))).join("\n");
  return { codigo: nuevo, reales, molde: limpiar(molde) };
}

/* ------------------------------------------------------------------ */
/* Partir el texto para que quepa                                      */
/* ------------------------------------------------------------------ */

/** Parte el texto en líneas de hasta `ancho` letras (una palabra más larga va sola). */
export function partir(texto: string, ancho: number): string[] {
  const lineas: string[] = [];
  let linea = "";
  for (const p of texto.split(/\s+/).filter(Boolean)) {
    if (linea && linea.length + 1 + p.length > ancho) {
      lineas.push(linea);
      linea = p;
    } else linea = linea ? `${linea} ${p}` : p;
  }
  if (linea) lineas.push(linea);
  return lineas.length ? lineas : [""];
}

/**
 * La forma de partir el texto que deja la letra más grande sin salirse de una caja de
 * `filas` líneas de `ancho` letras. `escala` 1 es el tamaño normal.
 */
export function encajar(texto: string, filas: number, ancho: number): { lineas: string[]; escala: number } {
  let mejor = { lineas: [texto], escala: 0 };
  for (let c = ancho; c <= Math.max(ancho, texto.length); c++) {
    const lineas = partir(texto, c);
    const largo = Math.max(1, ...lineas.map((l) => l.length));
    const escala = Math.min(1, filas / lineas.length, ancho / largo);
    if (escala > mejor.escala) mejor = { lineas, escala };
  }
  return mejor;
}

/* ------------------------------------------------------------------ */
/* Revolver                                                            */
/* ------------------------------------------------------------------ */

/** Números al azar con semilla (mulberry32): la misma semilla da el mismo orden. */
function azar(semilla: number) {
  let a = Math.floor(semilla * 2 ** 32) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Revuelve la lista. Nunca la deja en su orden original: eso delataría el orden del diagrama. */
export function barajar<T>(xs: readonly T[], semilla: number): T[] {
  const r = azar(semilla);
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  if (a.length > 1 && a.every((x, i) => x === xs[i])) a.push(a.shift() as T);
  return a;
}

/* ------------------------------------------------------------------ */
/* Leer y pintar el dibujo (solo en el navegador)                      */
/* ------------------------------------------------------------------ */

type Caja = { el: Element; textos: Element[] };

/**
 * Las cajas del dibujo, en el orden en que la IA las escribió. Las pistas quedan fuera:
 * el centro del mapa mental, las fechas de la línea de tiempo, los actores de la
 * secuencia, los títulos de los grupos y las palabras sobre las flechas.
 */
function cajasDe(raiz: ParentNode): Caja[] {
  const cajas: Caja[] = [];
  // Flujo y mapa mental.
  raiz.querySelectorAll("g.node").forEach((g) => {
    if (g.classList.contains("section-root")) return;
    const l = g.querySelector(".nodeLabel") ?? g.querySelector("text");
    if (l?.textContent?.trim()) cajas.push({ el: g, textos: [l] });
  });
  // Línea de tiempo: los eventos.
  raiz.querySelectorAll(".eventWrapper .timeline-node").forEach((g) => {
    const textos = [...g.querySelectorAll("text")];
    if (textos.length) cajas.push({ el: g, textos });
  });
  // Secuencia: los mensajes.
  raiz.querySelectorAll("text.messageText").forEach((x) => cajas.push({ el: x, textos: [x] }));
  return cajas;
}

/** Las palabras sobre las flechas, en el orden en que se dibujaron. */
function flechasDe(raiz: ParentNode): Caja[] {
  const out: Caja[] = [];
  raiz.querySelectorAll("g.edgeLabel").forEach((g) => {
    const t = g.querySelector("text");
    if (t && t.textContent?.trim()) out.push({ el: g, textos: [t] });
  });
  return out;
}

const esFila = (x: Element) => x.tagName.toLowerCase() === "tspan";

/** Las líneas de un texto de Mermaid: cada <tspan> de primer nivel es una línea. */
function lineasDe(t: Element): string[] {
  const filas = [...t.children].filter(esFila);
  const xs = filas.length ? filas.map((f) => f.textContent ?? "") : [t.textContent ?? ""];
  return xs.map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
}

export type Info = {
  /** Lo que dice la caja. */
  real: string;
  /** Líneas que caben en la caja. */
  filas: number;
  /** Letras por línea que caben. */
  ancho: number;
};

/**
 * Lee las cajas del dibujo. Si el código se igualó, el texto real sale de `igual` (el dibujo
 * solo muestra el relleno). Devuelve null si no logra saber qué caja es cuál.
 */
export function leerCajas(svg: string, igual: Igualado | null): Info[] | null {
  const t = document.createElement("template");
  t.innerHTML = svg;
  const infos: Info[] = [];
  for (const { el, textos } of cajasDe(t.content)) {
    const lineas = textos.flatMap(lineasDe);
    const visto = lineas.join(" ");
    const id = el.getAttribute("id")?.match(/-flowchart-(.+)-\d+$/)?.[1];
    const real = id ? igual?.reales.get(id) : undefined;
    if (real === undefined && igual && norma(visto) === norma(igual.molde)) return null;
    infos.push({
      real: real ?? limpiar(visto),
      filas: Math.max(1, lineas.length),
      ancho: Math.max(6, ...lineas.map((l) => l.length)),
    });
  }
  return infos;
}

/**
 * Lee las flechas del dibujo hecho con `igualarFlechas`. Devuelve null si no son tantas
 * como en el código o alguna no muestra el relleno: entonces no se sabría cuál es cuál.
 */
export function leerFlechas(svg: string, f: Flechas): Info[] | null {
  const t = document.createElement("template");
  t.innerHTML = svg;
  const ls = flechasDe(t.content);
  if (ls.length !== f.reales.length) return null;
  const infos: Info[] = [];
  for (const [k, { textos }] of ls.entries()) {
    const lineas = textos.flatMap(lineasDe);
    if (norma(lineas.join(" ")) !== norma(f.molde)) return null;
    infos.push({ real: f.reales[k], filas: Math.max(1, lineas.length), ancho: Math.max(6, ...lineas.map((l) => l.length)) });
  }
  return infos;
}

/** Cambia el texto de una etiqueta sin filas (HTML o una sola línea SVG). */
function poner(el: Element, texto: string) {
  const lineas = el.querySelectorAll("tspan");
  if (!lineas.length) {
    el.textContent = texto;
    return;
  }
  lineas[0].textContent = texto;
  for (let i = 1; i < lineas.length; i++) lineas[i].remove();
}

/**
 * Escribe `texto` en la caja, centrado y partido en líneas para que quepa; si no cabe,
 * achica la letra. `zoom` agranda la letra (para el ❓).
 */
function escribir(t: Element, texto: string, { filas, ancho }: Info, zoom = 1) {
  const molde = [...t.children].find((x) => esFila(x) && x.classList.contains("row"));
  if (!molde) return poner(t, texto);
  const encaje = zoom === 1 ? encajar(texto, filas, ancho) : { lineas: [texto], escala: zoom };
  const { lineas, escala } = encaje;
  [...t.children].forEach((x) => x.remove());
  // Las filas van cada 1,1 em (como las pone Mermaid); se corren para quedar centradas.
  const desfase = (1.1 * (filas / escala - lineas.length)) / 2;
  lineas.forEach((linea, k) => {
    const fila = molde.cloneNode(false) as Element;
    fila.setAttribute("y", `${(-0.1 + 1.1 * k + desfase).toFixed(3)}em`);
    fila.textContent = linea;
    t.append(fila);
  });
  if (escala !== 1) t.setAttribute("style", `font-size:${escala.toFixed(3)}em`);
}

export type Pinta = {
  texto: string;
  /** Atributos data-* que marcan el estado de la caja (vacia, puesta, bien…). */
  marcas: string[];
  /** Lo que lee un lector de pantalla. */
  nombre: string;
  /** Letra grande, para el ❓. */
  grande?: boolean;
};

/** Escribe en cada caja lo que diga `pinta` y devuelve el SVG listo para mostrar. */
export const pintarCajas = (svg: string, info: Info[], pinta: (i: number) => Pinta) => pintar(svg, info, pinta, cajasDe);

/** Lo mismo, pero en las palabras de las flechas. */
export const pintarFlechas = (svg: string, info: Info[], pinta: (i: number) => Pinta) => pintar(svg, info, pinta, flechasDe);

function pintar(svg: string, info: Info[], pinta: (i: number) => Pinta, lista: (r: ParentNode) => Caja[]): string {
  const t = document.createElement("template");
  t.innerHTML = svg;
  lista(t.content).forEach(({ el, textos }, i) => {
    if (!info[i]) return;
    const { texto, marcas, nombre, grande } = pinta(i);
    el.setAttribute("data-caja", String(i));
    el.setAttribute("tabindex", "0");
    el.setAttribute("role", "button");
    el.setAttribute("aria-label", nombre);
    for (const m of marcas) el.setAttribute(`data-${m}`, "");
    escribir(textos[0], texto, info[i], grande ? 1.2 : 1);
    textos.slice(1).forEach((x) => poner(x, ""));
  });
  return t.innerHTML;
}
