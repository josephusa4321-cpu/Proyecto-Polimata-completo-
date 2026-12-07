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

/** Avance de un conjunto de nodos: cuentan temas y retos (secciones y raíces son solo organización). */
export function progreso(nodos: Pick<Nodo, "tipo" | "estado">[]) {
  const contables = nodos.filter((n) => n.tipo === "tema" || n.tipo === "reto");
  const hechos = contables.filter((n) => n.estado === "hecho").length;
  const saltados = contables.filter((n) => n.estado === "saltado").length;
  const aprendiendo = contables.filter((n) => n.estado === "aprendiendo").length;
  const base = contables.length - saltados;
  return { total: contables.length, hechos, saltados, aprendiendo, pct: base > 0 ? Math.round((hechos / base) * 100) : 0 };
}

type PasoRuta = { id: string; padre_id: string | null; tipo: string; orden: number; estado: string; ficha_en?: string | null };

/**
 * El primer tema sin terminar del árbol, en el orden de la hoja de ruta
 * (cada rama completa antes de la siguiente, hermanos por `orden`).
 * Sin terminar: por estudiar, o empezado y sin ficha guardada.
 */
export function siguienteEnRuta<T extends PasoRuta>(nodos: T[], arbolId: string): T | null {
  const hijos = new Map<string, T[]>();
  for (const n of nodos) if (n.padre_id && n.id !== arbolId) hijos.set(n.padre_id, [...(hijos.get(n.padre_id) ?? []), n]);
  for (const lista of hijos.values()) lista.sort((a, b) => a.orden - b.orden);
  const pila = [...(hijos.get(arbolId) ?? [])].reverse();
  for (let n = pila.pop(); n; n = pila.pop()) {
    const estudiable = n.tipo === "tema" || n.tipo === "reto";
    if (estudiable && (n.estado === "pendiente" || (n.estado === "aprendiendo" && !n.ficha_en))) return n;
    pila.push(...[...(hijos.get(n.id) ?? [])].reverse());
  }
  return null;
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

/** Arco mínimo entre dos cajas vecinas de w×h sobre un círculo, en el ángulo a: a los lados manda el alto; arriba y abajo, el ancho. */
function arcoCaja(w: number, h: number, a: number, aire: number) {
  const s = Math.abs(Math.sin(a)), c = Math.abs(Math.cos(a));
  return Math.min(s > 1e-9 ? (w + aire) / s : Infinity, c > 1e-9 ? (h + aire) / c : Infinity);
}

const centroDe = (c: Caja) => ({ x: c.x + c.w / 2, y: c.y + c.h / 2 });

/** ¿Se pisan dos cajas (dejando `m` de aire)? */
function chocan(a: Caja, b: Caja, m: number) {
  return Math.abs(a.x + a.w / 2 - b.x - b.w / 2) < (a.w + b.w) / 2 + m && Math.abs(a.y + a.h / 2 - b.y - b.h / 2) < (a.h + b.h) / 2 + m;
}

/**
 * «Mi universo»: la raíz en el centro, las ramas y las áreas en anillos intermedios y TODOS
 * los árboles (`esPlaneta`) en el anillo de afuera, como planetas en una misma órbita.
 * Cada árbol recibe el arco que necesita según dónde cae (a los lados manda su alto; arriba y
 * abajo, su ancho), con aire entre ramas y entre áreas, y cada rama o área queda en medio de
 * sus árboles. La primera rama queda arriba. Al final se comprueba que ninguna caja pise a otra;
 * si alguna lo hace, todo se aleja un poco del centro. Coordenadas con la raíz en (0, 0).
 */
export function disponerUniverso(
  raiz: string,
  hijosDe: Hijos,
  medida: Medida,
  esPlaneta: (id: string) => boolean,
  { aire = 24, entreRamas = 150, entreAreas = 70 } = {},
) {
  const cajas = new Map<string, Caja>();
  const m0 = medida(raiz);
  const ponerRaiz = () => cajas.set(raiz, { id: raiz, x: -m0.w / 2, y: -m0.h / 2, w: m0.w, h: m0.h, prof: 0 });
  ponerRaiz();

  // Hojas en orden (los árboles, y las ramas o áreas todavía vacías), cada una con su ruta desde la raíz.
  type Hoja = { id: string; ruta: string[]; planeta: boolean; w: number; h: number };
  const hojas: Hoja[] = [];
  const centros: { id: string; prof: number; desde: number; hasta: number }[] = [];
  const recorrer = (id: string, ruta: string[]) => {
    const hijos = hijosDe(id);
    if (id !== raiz && (esPlaneta(id) || !hijos.length)) {
      hojas.push({ id, ruta: [...ruta, id], planeta: esPlaneta(id), ...medida(id) });
      return;
    }
    const desde = hojas.length;
    hijos.forEach((h) => recorrer(h, [...ruta, id]));
    if (id !== raiz) centros.push({ id, prof: ruta.length, desde, hasta: hojas.length - 1 });
  };
  recorrer(raiz, []);
  const n = hojas.length;
  if (!n) return { cajas, orbitas: [] as number[] };

  // Aire entre una hoja y la siguiente: mucho entre ramas distintas, algo entre áreas.
  const hueco = (a: Hoja, b: Hoja) =>
    a === b ? 0 : a.ruta[1] !== b.ruta[1] ? entreRamas : a.ruta[2] !== b.ruta[2] && Math.max(a.ruta.length, b.ruta.length) > 3 ? entreAreas : 0;

  // El arco de cada hoja depende de su ángulo y el ángulo, de los arcos: unas vueltas hasta que se asienta.
  const otraRama = hojas.findIndex((h) => h.ruta[1] !== hojas[0].ruta[1]);
  const finPrimera = (otraRama === -1 ? n : otraRama) - 1;
  let ang = hojas.map((_, i) => -Math.PI / 2 + (2 * Math.PI * i) / n);
  let largo = 0;
  const VUELTAS = 12;
  // Distancia entre la hoja i y la siguiente j, medida en la dirección que las une (el ángulo medio).
  const paso = (i: number, j: number, aj: number) =>
    arcoCaja((hojas[i].w + hojas[j].w) / 2, (hojas[i].h + hojas[j].h) / 2, (ang[i] + aj) / 2, aire) + hueco(hojas[i], hojas[j]);
  for (let v = 0; v < VUELTAS; v++) {
    const s = [0];
    for (let i = 1; i < n; i++) s[i] = s[i - 1] + paso(i - 1, i, ang[i]);
    largo = s[n - 1] + paso(n - 1, 0, ang[0] + 2 * Math.PI);
    const medio = (s[0] + s[finPrimera]) / 2;
    const nuevo = s.map((x) => -Math.PI / 2 + (2 * Math.PI * (x - medio)) / largo);
    ang = v < 2 || v === VUELTAS - 1 ? nuevo : ang.map((a, i) => (a + nuevo[i]) / 2);
  }

  // Anillos: ramas, áreas… repartidos parejo entre la raíz y la órbita de los árboles.
  const profHub = (h: Hoja) => h.ruta.length - 1;
  const profMax = Math.max(0, ...centros.map((c) => c.prof), ...hojas.filter((h) => !h.planeta).map(profHub));
  const medio = (w: number, h: number) => Math.max(w, h) / 2;
  const r0 = medio(m0.w, m0.h);
  const medioPorProf = Array.from({ length: profMax + 1 }, () => 0);
  for (const c of centros) medioPorProf[c.prof] = Math.max(medioPorProf[c.prof], medio(medida(c.id).w, medida(c.id).h));
  for (const h of hojas) if (!h.planeta) medioPorProf[profHub(h)] = Math.max(medioPorProf[profHub(h)], medio(h.w, h.h));
  const medioPlaneta = Math.max(0, ...hojas.filter((h) => h.planeta).map((h) => medio(h.w, h.h)));
  const minimo = r0 + medioPorProf.slice(1).reduce((t, m) => t + 2 * aire + 2 * m, 0) + 2 * aire + medioPlaneta;
  const R = Math.max(largo / (2 * Math.PI), minimo);
  const anillo = (p: number) => r0 + ((R - r0) * p) / (profMax + 1);

  const poner = (id: string, r: number, a: number, prof: number) => {
    const { w, h } = medida(id);
    cajas.set(id, { id, x: r1(r * Math.cos(a) - w / 2), y: r1(r * Math.sin(a) - h / 2), w, h, prof, angulo: r1(a * 1000) / 1000 });
  };
  let escala = 1;
  for (let vuelta = 0; vuelta < 40; vuelta++) {
    cajas.clear();
    ponerRaiz();
    hojas.forEach((h, i) => poner(h.id, (h.planeta ? R : anillo(profHub(h))) * escala, ang[i], profHub(h)));
    for (const c of centros) poner(c.id, anillo(c.prof) * escala, (ang[c.desde] + ang[c.hasta]) / 2, c.prof);
    const lista = [...cajas.values()];
    if (!lista.some((a, i) => lista.some((b, j) => j > i && chocan(a, b, 10)))) break;
    escala *= 1.05;
  }

  const enUso = new Set<number>();
  for (const c of centros) enUso.add(c.prof);
  for (const h of hojas) enUso.add(h.planeta ? profMax + 1 : profHub(h));
  const orbitas = [...enUso].sort((a, b) => a - b).map((p) => r1((p > profMax ? R : anillo(p)) * escala));
  return { cajas, orbitas };
}

/**
 * Enlace de padre a hijo como en un dendrograma radial: sale del padre y llega al hijo
 * en dirección radial, así nunca cruza por debajo de las cajas vecinas.
 */
export function enlaceRadial(padre: Caja, hijo: Caja) {
  const P = centroDe(padre), H = centroDe(hijo);
  // Solo sumas, productos y raíces (sin seno ni coseno): así el servidor y el navegador dan lo mismo.
  const rp = Math.sqrt(P.x * P.x + P.y * P.y), rh = Math.sqrt(H.x * H.x + H.y * H.y), rm = (rp + rh) / 2;
  const kh = rh > 0 ? rm / rh : 0;
  const C1 = rp < 1 ? { x: H.x * kh, y: H.y * kh } : { x: (P.x * rm) / rp, y: (P.y * rm) / rp };
  return `M ${r1(P.x)} ${r1(P.y)} C ${r1(C1.x)} ${r1(C1.y)} ${r1(H.x * kh)} ${r1(H.y * kh)} ${r1(H.x)} ${r1(H.y)}`;
}

/**
 * Curva entre dos cajas del universo: sale de cada una hacia el centro y se hunde solo lo
 * necesario para no pasar por debajo de ninguna otra caja (o salta por fuera si es más limpio).
 */
export function curvaEntre(a: Caja, b: Caja, todas: Caja[]) {
  const A = centroDe(a), B = centroDe(b);
  const dentro = (x: number, y: number, c: Caja, m: number) => x > c.x - m && x < c.x + c.w + m && y > c.y - m && y < c.y + c.h + m;
  const otras = todas.filter((c) => c.id !== a.id && c.id !== b.id);
  let mejor = { s: 0.5, choques: Infinity };
  // Primero curvas suaves hacia adentro; si algo estorba, un puente por fuera; si no, más hondo.
  for (const s of [0.86, 0.76, 0.66, 1.22, 0.56, 0.46, 0.36, 0.26]) {
    let choques = 0;
    for (let i = 1; i < 60; i++) {
      const t = i / 60, u = 1 - t;
      const k0 = u * u * u, k1 = 3 * u * u * t * s, k2 = 3 * u * t * t * s, k3 = t * t * t;
      const x = (k0 + k1) * A.x + (k2 + k3) * B.x;
      const y = (k0 + k1) * A.y + (k2 + k3) * B.y;
      if (dentro(x, y, a, 2) || dentro(x, y, b, 2)) continue;
      if (otras.some((c) => dentro(x, y, c, 8))) choques++;
    }
    if (choques < mejor.choques) mejor = { s, choques };
    if (!choques) break;
  }
  const { s } = mejor;
  return `M ${r1(A.x)} ${r1(A.y)} C ${r1(A.x * s)} ${r1(A.y * s)} ${r1(B.x * s)} ${r1(B.y * s)} ${r1(B.x)} ${r1(B.y)}`;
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
