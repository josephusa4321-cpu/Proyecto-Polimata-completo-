/**
 * «Mi universo» de conocimiento: un solo árbol de nodos con profundidad libre
 *   raiz → rama → (area) → arbol → seccion → tema → tema…  (+ «reto»)
 * y conexiones entre cualquier par de nodos.
 */

export type TipoNodo = "raiz" | "rama" | "area" | "arbol" | "seccion" | "tema" | "reto";
export type Estado = "pendiente" | "aprendiendo" | "hecho" | "saltado";
export type Fuerza = "critico" | "alto" | "medio";
export type Recurso = { titulo: string; url: string };

export type Nodo = {
  id: string;
  padre_id: string | null;
  arbol_id: string | null;
  tipo: TipoNodo;
  titulo: string;
  descripcion: string | null;
  codigo: string | null;
  icono: string | null;
  color: string | null;
  fuente: string | null;
  orden: number;
  estado: Estado;
  recursos: Recurso[];
  notas: string | null;
  meta: Record<string, unknown>;
};

export type Conexion = {
  id: string;
  desde_id: string;
  hacia_id: string;
  tipo: "prerequisito" | "relacion";
  fuerza: Fuerza | null;
  nota: string | null;
  desde_arbol_id: string | null;
  hacia_arbol_id: string | null;
  desde_titulo: string;
  hacia_titulo: string;
};

export const COLUMNAS_NODO = "id, padre_id, arbol_id, tipo, titulo, descripcion, codigo, icono, color, fuente, orden, estado, recursos, notas, meta";
export const COLUMNAS_CONEXION = "id, desde_id, hacia_id, tipo, fuerza, nota, desde_arbol_id, hacia_arbol_id, desde_titulo, hacia_titulo";

export const FUERZA: Record<Fuerza, { texto: string; color: string }> = {
  critico: { texto: "Crítica", color: "#e5484d" },
  alto: { texto: "Alta", color: "#e8a317" },
  medio: { texto: "Media", color: "#17a05d" },
};

/* ------------------------------------------------------------------ */
/* Esquema en texto → nodos                                            */
/* ------------------------------------------------------------------ */

export type NodoEsquema = { tipo: "seccion" | "tema" | "reto"; titulo: string; descripcion: string | null; padre: number | null };

/**
 *   # Título del árbol            (opcional)
 *   > Descripción                 (opcional)
 *   ## Sección :: descripción     → rama principal
 *   - Tema :: descripción         → cuelga de la sección
 *     - Subtema                   → cada 2 espacios, un nivel más (sin límite)
 *   - ⚔️ Reto :: descripción      → proyecto o desafío
 */
export function leerEsquema(texto: string) {
  let titulo: string | null = null;
  let descripcion: string | null = null;
  const nodos: NodoEsquema[] = [];
  let seccion: number | null = null;
  let pila: { sangria: number; idx: number }[] = [];

  const separar = (s: string) => {
    const [t, ...d] = s.split("::");
    return { titulo: t.trim().replace(/\*\*/g, "").slice(0, 200), descripcion: d.join("::").trim() || null };
  };

  for (const cruda of texto.split(/\r?\n/)) {
    if (!cruda.trim()) continue;
    const sangria = cruda.match(/^\s*/)![0].replace(/\t/g, "  ").length;
    const linea = cruda.trim();
    if (/^#\s+/.test(linea)) {
      titulo = linea.replace(/^#\s+/, "").trim();
    } else if (/^>\s*/.test(linea)) {
      descripcion = linea.replace(/^>\s*/, "").trim();
    } else if (/^#{2,}\s+/.test(linea)) {
      const c = separar(linea.replace(/^#{2,}\s+/, ""));
      if (!c.titulo) continue;
      nodos.push({ tipo: "seccion", ...c, padre: null });
      seccion = nodos.length - 1;
      pila = [];
    } else if (/^([-*•]|\d+[.)])\s+/.test(linea)) {
      const c = separar(linea.replace(/^([-*•]|\d+[.)])\s+/, ""));
      if (!c.titulo) continue;
      while (pila.length && pila[pila.length - 1].sangria >= sangria) pila.pop();
      const padre = pila.length ? pila[pila.length - 1].idx : seccion;
      const reto = /^(⚔️|🏆|👑|\[reto\])/i.test(c.titulo);
      nodos.push({ tipo: reto ? "reto" : "tema", ...c, titulo: c.titulo.replace(/^\[reto\]\s*/i, ""), padre });
      pila.push({ sangria, idx: nodos.length - 1 });
    }
  }
  return { titulo, descripcion, nodos };
}

/** Prompt para que cualquier IA convierta una hoja de ruta (link, foto o lista) en el esquema. */
export const PROMPT_ESQUEMA = `Quiero convertir una hoja de ruta de estudio en un árbol de conocimiento para mi app.
Te paso la hoja de ruta (un link, una foto o una lista). Devuélvemela en ESPAÑOL con este formato exacto, sin nada más:

# Título del árbol
> Una frase de para qué sirve aprender esto.
## Rama principal :: Una frase de qué abarca.
- Tema :: Una frase clara de qué es y para qué sirve.
  - Subtema :: Una frase corta.
    - Sub-subtema (si hace falta)
- ⚔️ Reto :: Un proyecto práctico para aplicar esta rama.

REGLAS
- 4 a 10 ramas principales (##), en el orden en que conviene aprender.
- Los niveles se marcan con 2 espacios antes del guion. Usa subniveles cuando un tema dependa de otro: así el árbol se ramifica de verdad.
- Las descripciones van después de " :: ", en una línea, en lenguaje sencillo.
- Al final de cada rama, un reto práctico que empiece con "⚔️".
- Mantén los nombres técnicos conocidos y tradúcelos entre paréntesis si ayuda.
- No inventes temas que no estén en la hoja de ruta, salvo un prerrequisito obvio que falte.`;

/** Prompts del panel «Aprende con IA»: funcionan en cualquier IA. */
export function promptNodo(tipo: "explicar" | "ensenar" | "quiz", n: { titulo: string; descripcion: string | null }, ruta: string[]) {
  const camino = ruta.filter(Boolean).join(" › ");
  const donde = `Estoy estudiando «${n.titulo}»${camino ? ` (${camino})` : ""}.${n.descripcion ? ` Contexto: ${n.descripcion}` : ""}`;
  const estilo = `Tengo TDAH: frases cortas, ejemplos concretos de la vida real y nada de párrafos largos. Escríbeme en español.`;
  if (tipo === "explicar")
    return `${donde}
${estilo}

Explícamelo en 2 minutos:
1. Un «¿Sabías que…?» sorprendente para engancharme.
2. Qué es, en 3 frases simples.
3. Una analogía con algo cotidiano.
4. Un ejemplo concreto (si es técnico, un mini ejemplo de código o de números).
5. Para qué me sirve en la práctica y con qué otras áreas se conecta.`;
  if (tipo === "ensenar")
    return `${donde}
${estilo}

Sé mi tutor y enséñamelo paso a paso:
- Divídelo en 3 o 4 bocados. Después de cada bocado, hazme UNA pregunta para ver si entendí y espera mi respuesta antes de seguir.
- Usa una analogía maestra que conecte todo.
- Si me equivoco, no me des la respuesta: dame una pista.
- Al final, resume en 5 viñetas lo que debe quedarme claro y dime cuál es el siguiente tema natural.`;
  return `${donde}
${estilo}

Ponme a prueba con 6 preguntas, UNA a la vez (espera mi respuesta antes de la siguiente):
1. Explícalo con tus palabras (recuerdo libre).
2–4. Tres de selección múltiple DIFÍCILES, con distractores creíbles. Antes de responder, pregúntame qué tan seguro estoy: seguro / dudo / adivino.
5. Un caso práctico donde tenga que aplicarlo.
6. «¿Cuál de estas afirmaciones es FALSA?»
Al final dame: Puntaje X/6, qué domino, dónde tengo «falsa seguridad» (acerté adivinando o fallé estando seguro) y qué repasar.`;
}

/** Avance de un conjunto de nodos: cuentan temas y retos (secciones y raíces son solo organización). */
export function progreso(nodos: Pick<Nodo, "tipo" | "estado">[]) {
  const contables = nodos.filter((n) => n.tipo === "tema" || n.tipo === "reto");
  const hechos = contables.filter((n) => n.estado === "hecho").length;
  const saltados = contables.filter((n) => n.estado === "saltado").length;
  const aprendiendo = contables.filter((n) => n.estado === "aprendiendo").length;
  const base = contables.length - saltados;
  return { total: contables.length, hechos, saltados, aprendiendo, pct: base > 0 ? Math.round((hechos / base) * 100) : 0 };
}

/* ------------------------------------------------------------------ */
/* Disposición en el lienzo                                            */
/* ------------------------------------------------------------------ */

export type Caja = { id: string; x: number; y: number; w: number; h: number; prof: number; angulo?: number; lado?: "izq" | "der" };

/** Redondeo a décimas: cos/sin pueden diferir en el último decimal entre servidor y navegador (y romper la hidratación). */
export const r1 = (v: number) => Math.round(v * 10) / 10;
type Medida = (id: string) => { w: number; h: number };
type Hijos = (id: string) => string[];

/** Alto aproximado de una caja según el largo del título (las cajas tienen ancho fijo). */
export function altoCaja(titulo: string, ancho: number, grande = false) {
  const porLinea = Math.max(10, Math.floor((ancho - 28) / (grande ? 8.4 : 7.2)));
  const lineas = Math.min(4, Math.max(1, Math.ceil(titulo.length / porLinea)));
  return 22 + lineas * (grande ? 21 : 18);
}

/**
 * Ramas hacia la derecha (como un mapa mental): cada nivel es una columna y cada
 * padre queda centrado frente a sus hijos. Nada queda en una sola línea.
 */
export function disponerRamas(raiz: string, hijosDe: Hijos, medida: Medida, sep = { x: 70, y: 12, grupo: 26 }) {
  const cajas = new Map<string, Caja>();
  const anchoCol: number[] = [];
  const medirCol = (id: string, p: number) => {
    anchoCol[p] = Math.max(anchoCol[p] ?? 0, medida(id).w);
    hijosDe(id).forEach((h) => medirCol(h, p + 1));
  };
  medirCol(raiz, 0);
  const xCol: number[] = [];
  anchoCol.reduce((x, w, i) => ((xCol[i] = x), x + w + sep.x), 0);

  let cursor = 0;
  const bajar = (id: string, dy: number) => {
    const c = cajas.get(id);
    if (c) c.y += dy;
    hijosDe(id).forEach((h) => bajar(h, dy));
  };
  const colocar = (id: string, p: number): number => {
    const { w, h } = medida(id);
    const hijos = hijosDe(id);
    if (!hijos.length) {
      cajas.set(id, { id, x: xCol[p], y: cursor, w, h, prof: p });
      cursor += h + sep.y;
      return cursor - sep.y - h / 2;
    }
    const inicio = cursor;
    const centros = hijos.map((hijo, i) => {
      const c = colocar(hijo, p + 1);
      if (p === 0 && i < hijos.length - 1) cursor += sep.grupo; // aire entre ramas principales
      return c;
    });
    let centro = (centros[0] + centros[centros.length - 1]) / 2;
    if (centro - h / 2 < inicio) {
      const d = inicio - (centro - h / 2);
      hijos.forEach((hijo) => bajar(hijo, d));
      cursor += d;
      centro += d;
    }
    cajas.set(id, { id, x: xCol[p], y: centro - h / 2, w, h, prof: p });
    cursor = Math.max(cursor, centro + h / 2 + sep.y);
    return centro;
  };
  colocar(raiz, 0);
  return cajas;
}

/**
 * Mapa mental: las ramas principales se reparten a la DERECHA y a la IZQUIERDA de la raíz
 * (se leen en el sentido del reloj). Ocupa la mitad de alto que todo a un solo lado.
 */
export function disponerMapa(raiz: string, hijosDe: Hijos, medida: Medida, pesoFijo?: (id: string) => number) {
  const hijos = hijosDe(raiz);
  // Con `pesoFijo` (tamaño del árbol completo) cada rama se queda en su lado aunque se abran o cierren otras.
  const peso = (id: string): number => {
    if (pesoFijo) return pesoFijo(id);
    const hs = hijosDe(id);
    return hs.length ? hs.reduce((t, h) => t + peso(h), 0) : 1;
  };
  const pesos = hijos.map(peso);
  const total = pesos.reduce((a, b) => a + b, 0);
  const der: string[] = [];
  const izq: string[] = [];
  let acum = 0;
  hijos.forEach((h, i) => {
    (hijos.length < 3 || acum + pesos[i] / 2 <= total / 2 ? der : izq).push(h);
    acum += pesos[i];
  });
  izq.reverse(); // sentido del reloj: el lado izquierdo sube
  const lado = (grupo: string[]) => disponerRamas(raiz, (id) => (id === raiz ? grupo : hijosDe(id)), medida);
  const D = lado(der);
  const rD = D.get(raiz)!;
  const cajas = new Map<string, Caja>();
  for (const [id, c] of D) cajas.set(id, id === raiz ? c : { ...c, lado: "der" });
  if (izq.length) {
    const I = lado(izq);
    const rI = I.get(raiz)!;
    const dy = rD.y + rD.h / 2 - (rI.y + rI.h / 2);
    for (const [id, c] of I) if (id !== raiz) cajas.set(id, { ...c, x: rD.w - (c.x + c.w), y: c.y + dy, lado: "izq" });
  }
  return cajas;
}

/**
 * Radial (como una galaxia): la raíz en el centro y cada nivel en un anillo.
 * Cada hoja recibe un trozo de ángulo; los padres quedan en medio de sus hijos.
 */
export function disponerRadial(raiz: string, hijosDe: Hijos, medida: Medida, anillo = 230, hueco = 64) {
  const hojas: string[] = [];
  let profMax = 0;
  const recorrer = (id: string, p: number) => {
    profMax = Math.max(profMax, p);
    const hijos = hijosDe(id);
    if (!hijos.length && id !== raiz) hojas.push(id);
    hijos.forEach((h) => recorrer(h, p + 1));
  };
  recorrer(raiz, 0);
  // El anillo exterior debe tener espacio para todas las hojas.
  const paso = Math.max(anillo, profMax ? (hojas.length * hueco) / (2 * Math.PI) / profMax : anillo);
  const slot = (2 * Math.PI) / Math.max(1, hojas.length);
  const cajas = new Map<string, Caja>();
  let k = 0;
  const colocar = (id: string, p: number): number => {
    const hijos = hijosDe(id);
    let a: number;
    if (!hijos.length) a = (k++ + 0.5) * slot - Math.PI / 2;
    else {
      const as = hijos.map((h) => colocar(h, p + 1));
      a = (as[0] + as[as.length - 1]) / 2;
    }
    const { w, h } = medida(id);
    const r = p * paso;
    cajas.set(id, { id, x: r1(r * Math.cos(a) - w / 2), y: r1(r * Math.sin(a) - h / 2), w, h, prof: p, angulo: r1(a * 1000) / 1000 });
    return a;
  };
  colocar(raiz, 0);
  return cajas;
}

/** Rectángulo que contiene todas las cajas. */
export function limites(cajas: Iterable<Caja>) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const c of cajas) {
    x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y);
    x1 = Math.max(x1, c.x + c.w); y1 = Math.max(y1, c.y + c.h);
  }
  return Number.isFinite(x0) ? { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 } : { x0: 0, y0: 0, x1: 0, y1: 0, w: 0, h: 0 };
}
