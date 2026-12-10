/**
 * Bitácora de estudio: la ficha que entrega la IA, su examen y el repaso espaciado.
 *
 * El lector es tolerante a propósito. Cada IA decora a su manera (negritas, emojis,
 * títulos numerados, frases de cortesía, bloques de código), así que se busca el
 * contenido en vez de exigir un formato perfecto. El archivo no importa nada para
 * poder probarlo con `node` directamente.
 */

export type Ficha = {
  trata: string;
  concepto: string;
  /** Con qué se confunde y en qué se diferencia. */
  distinguir: string[];
  ancla: string;
  recordar: string[];
  pregunta: string;
  hechos: string[];
  fuentes: string[];
};

export type Opcion = { letra: string; texto: string };
export type TipoPregunta = "abierta" | "opcion";
export type Pregunta = {
  n: number;
  tipo: TipoPregunta;
  texto: string;
  opciones: Opcion[];
  correcta: string; // letra, solo en las de opción
  respuesta: string; // respuesta modelo, solo en las abiertas
  porque: string;
};
/** `pendientes`: preguntas que fallaste (o acertaste adivinando) en el último intento. */
export type Examen = { preguntas: Pregunta[]; pendientes: number[]; intentos: number; creado: string };
/**
 * Preguntas de repaso: cada repaso toma las siguientes que nunca has visto, en orden.
 * Así no repasas memorizando la respuesta de siempre. `vistas`: los `n` ya usados.
 */
export type Banco = { preguntas: Pregunta[]; vistas: number[]; creado: string };
/** Preguntas nuevas en cada repaso. */
export const POR_REPASO = 3;
/** Preguntas de repaso que se piden de una vez (3 repasos de 3). */
export const N_BANCO = 9;

export type Lectura = {
  /** «prompt»: pegaste el prompt en vez de la respuesta de la IA. «banco»: solo vinieron preguntas de repaso. */
  modo: "ficha" | "examen" | "banco" | "prompt" | "nada";
  ficha: Ficha;
  preguntas: Pregunta[];
  /** Las preguntas de repaso que vinieron. */
  banco: Pregunta[];
  /** Preguntas de opción donde la correcta es claramente la más larga, y cuántas de opción hay. */
  largas: number;
  deOpcion: number;
  /** Impiden guardar. */
  faltan: string[];
  /** Se puede guardar igual. */
  avisos: string[];
};

export const ROTULOS = {
  trata: "De qué trata",
  concepto: "Concepto",
  distinguir: "Cómo distinguirlo",
  ancla: "Concepto ancla",
  recordar: "Lo que debes recordar",
  pregunta: "Pregunta para pensar",
  hechos: "Hechos reveladores",
  fuentes: "Fuentes",
} as const;

export const fichaVacia = (): Ficha => ({ trata: "", concepto: "", distinguir: [], ancla: "", recordar: [], pregunta: "", hechos: [], fuentes: [] });

/* ------------------------------------------------------------------ */
/* Lector de fichas                                                    */
/* ------------------------------------------------------------------ */

type Seccion = keyof typeof ROTULOS | "examen" | "banco";

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const clave = (s: string) =>
  sinAcentos(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\d+\s+/, "");

const ALIAS: Record<Seccion, string[]> = {
  // Además de los títulos de la plantilla, los que las IA suelen inventar cuando no la siguen.
  trata: ["de que trata", "de que se trata", "la idea en una frase", "la idea central", "el problema", "por que importa"],
  concepto: ["concepto", "el concepto", "el mecanismo", "el mecanismo central", "mecanismo central", "como funciona"],
  distinguir: ["como distinguirlo", "como distinguirla", "no confundir con", "no lo confundas con", "conceptos cercanos", "diferencias con conceptos cercanos"],
  ancla: ["concepto ancla", "ancla", "imagen ancla", "como recordarlo", "como recordarla", "imagen para recordar"],
  recordar: ["lo que debes recordar", "debes recordar", "para recordar", "ideas clave", "lo esencial"],
  pregunta: ["pregunta para pensar", "pregunta"],
  hechos: ["hechos reveladores", "sabias que", "hechos"],
  fuentes: ["fuentes", "fuente"],
  examen: ["examen", "mini examen", "tu examen"],
  // Sin «banco» a secas: una viñeta «**Banco**: …» de la ficha abriría la sección.
  banco: ["preguntas de repaso", "preguntas para tus repasos", "preguntas para repasar", "banco de preguntas", "banco de repaso"],
};
const TITULO = new Map<string, Seccion>(
  (Object.keys(ALIAS) as Seccion[]).flatMap((k) => ALIAS[k].map((a): [string, Seccion] => [a, k])),
);
/** Demasiado comunes para aceptarlos con texto en la misma línea («Pregunta: …»). */
const SOLO_EN_SU_LINEA = new Set(["pregunta", "hechos", "fuente"]);
const RAYA = /^\s*([-*_=])(?:\s*\1){2,}\s*$/;
const FENCE = /^\s*(`{3,}|~{3,})/;
/** Marcas de los prompts de la app: si aparecen, pegaste el prompt y no la respuesta. */
const FIRMAS_PROMPT = ["CÓMO ENTREGARLA", "Eres el tutor de un autodidacta"];

function titulo(linea: string): { k: Seccion; resto: string } | null {
  const t = linea.trim();
  if (!t) return null;
  if (t.length <= 70) {
    const k = TITULO.get(clave(t)) ?? TITULO.get(clave(t.replace(/\s*\([^)]*\)[\s*_:]*$/u, "")));
    if (k) return { k, resto: "" };
    // Un título Markdown largo que empieza como uno conocido: «## El mecanismo central: la mirada…».
    if (/^#{1,4}\s/.test(t)) {
      const c = clave(t);
      for (const [alias, sec] of TITULO) if (alias.includes(" ") && c.startsWith(alias + " ")) return { k: sec, resto: "" };
    }
  }
  const m = t.match(/^([^:：]{2,45})[:：]\s*(.+)$/u);
  if (m) {
    const c = clave(m[1]);
    const k = TITULO.get(c);
    if (k && !SOLO_EN_SU_LINEA.has(c)) {
      const resto = m[2].replace(/^[*_\s]+/u, "");
      return { k, resto: /^\[\s*\]$/.test(resto) ? "" : resto };
    }
  }
  return null;
}
const contar = (texto: string) => texto.split("\n").filter((l) => titulo(l)).length;

/**
 * Si hay bloques de código, se queda con lo que va del primero al último,
 * salvo que así se pierdan títulos (código suelto dentro de la ficha).
 */
function recortar(texto: string): string {
  const lineas = texto.split("\n");
  const f = lineas.flatMap((l, i) => (FENCE.test(l) ? [i] : []));
  if (!f.length) return texto;
  const dentro = lineas.slice(f[0] + 1, f.length > 1 ? f[f.length - 1] : lineas.length).join("\n");
  return contar(dentro) >= contar(texto) ? dentro : texto;
}

/**
 * La IA a veces parte la respuesta en dos bloques: «```», una frase («Y aquí el examen:»)
 * y «```text» justo antes del siguiente título. Esa costura no es contenido.
 * Una apertura con lenguaje («```text») nunca cierra un bloque, así que es la señal segura.
 */
function podarCostura(lineas: string[]) {
  let i = lineas.length - 1;
  while (i >= 0 && !lineas[i].trim()) i--;
  if (i < 0 || !/^\s*(`{3,}|~{3,})\s*\S/.test(lineas[i])) return;
  let j = i - 1;
  while (j >= 0 && !FENCE.test(lineas[j]) && i - j <= 4) j--;
  lineas.length = j >= 0 && /^\s*(`{3,}|~{3,})\s*$/.test(lineas[j]) ? j : i;
}

function secciones(texto: string): Partial<Record<Seccion, string>> {
  const out: Partial<Record<Seccion, string[]>> = {};
  let actual: Seccion | null = null;
  for (const linea of texto.split("\n")) {
    if (RAYA.test(linea)) continue;
    const t = titulo(linea);
    if (t && !(t.k in out)) {
      if (actual) podarCostura(out[actual]!);
      out[t.k] = t.resto ? [t.resto] : [];
      actual = t.k;
      continue;
    }
    if (actual) out[actual]!.push(linea);
  }
  const res: Partial<Record<Seccion, string>> = {};
  for (const k of Object.keys(out) as Seccion[]) {
    let lineas = out[k]!;
    // Un bloque de código abierto y no cerrado es basura de copiar (dos bloques, respuesta cortada).
    if (lineas.filter((l) => FENCE.test(l)).length % 2) lineas = lineas.filter((l) => !FENCE.test(l));
    res[k] = lineas.join("\n").trim();
  }
  return res;
}

/** Una tabla Markdown se vuelve viñetas «- **col1**: col2 · col3» (sin encabezado ni separador). */
function sinTablas(texto: string): string {
  const lineas = texto.split("\n");
  const esFila = (l: string) => /^\s*\|.*\|\s*$/.test(l);
  const esSeparador = (l: string) => /^\s*\|[\s:|-]+\|\s*$/.test(l);
  return lineas
    .flatMap((l, i) => {
      if (!esFila(l)) return [l];
      if (esSeparador(l) || (i + 1 < lineas.length && esSeparador(lineas[i + 1]))) return [];
      const celdas = l.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim()).filter(Boolean);
      if (!celdas.length) return [];
      const [primera, ...resto] = celdas;
      return [`- ${/^\*\*.*\*\*$/.test(primera) ? primera : `**${primera}**`}: ${resto.join(" · ")}`];
    })
    .join("\n");
}

const MARCA = /^(?:[-*•+▪►–]|\d+[.)])\s+(.*)$/u;
/** Viñetas de una sección. Sin viñetas, cada línea es una idea. */
function items(texto: string): string[] {
  // Un «```» suelto corta la lista igual que una línea en blanco.
  const lineas = texto.split("\n").map((l) => (FENCE.test(l) ? "" : l.trim()));
  if (!lineas.some((l) => MARCA.test(l))) return lineas.filter(Boolean);
  const res: string[] = [];
  let pegado = false; // la línea anterior era parte de una viñeta
  for (const l of lineas) {
    if (!l) {
      pegado = false;
      continue;
    }
    const m = l.match(MARCA);
    if (m) {
      res.push(m[1].trim());
      pegado = true;
    } else if (pegado) res[res.length - 1] += " " + l;
  }
  return res.filter(Boolean);
}

/* ------------------------------------------------------------------ */
/* Lector del examen                                                   */
/* ------------------------------------------------------------------ */

const RE_CAB = /^[\s>*_#]*(?:p|pregunta)\s*(\d{1,3})(?!\d)(.*)$/iu;
const RE_CAB_NUM = /^[\s>*_#]*(\d{1,3})[.)](?!\d)(.*)$/u;
const RE_OPC = /^[\s>*_\-•]*[(\[]?([a-f])[)\].:][*_]*\s+(.+)$/iu;
const RE_TAG =
  /^[\s>*_\-•]*(respuesta\s+correcta|correcta|respuesta\s+modelo|respuesta|soluci[oó]n|por\s*qu[eé]|porque|explicaci[oó]n|justificaci[oó]n)[*_\s]*[:：\-–—][*_\s]*(.*)$/iu;
const RE_SOLO_TIPO =
  /^(opci[oó]n(\s+m[uú]ltiple)?|selecci[oó]n\s+m[uú]ltiple|abierta|pregunta\s+abierta|recuerdo\s+libre|caso(\s+pr[aá]ctico)?|verdadero\s+o\s+falso)$/iu;
const tipoDe = (s: string): TipoPregunta | null =>
  /opci|m[uú]ltiple|selecci|falsa|verdadero/iu.test(s)
    ? "opcion"
    : /abiert|libre|caso|explica|desarroll/iu.test(s)
      ? "abierta"
      : null;
/** Limpia lo que sobra al lado de «P1»: puntos, dos puntos, guiones, asteriscos. */
const limpiarCab = (s: string) => s.replace(/^[\s*_.:)\-–—]+/u, "").replace(/[\s*_]+$/u, "").trim();
/** Limpia el valor de una opción o etiqueta: solo negritas y espacios (un «-5» se queda). */
const limpiarVal = (s: string) => s.replace(/^[\s*_]+/u, "").replace(/[\s*_]+$/u, "").trim();

function letraCorrecta(texto: string, opciones: Opcion[]): string {
  const letras = new Set(opciones.map((o) => o.letra));
  // Primero las mayúsculas sueltas: «corresponde a la B» no debe leerse como «a».
  const candidatas = [
    ...texto.matchAll(/(?:^|[^\p{L}])([A-F])(?!\p{L})/gu),
    ...texto.matchAll(/(?:^|[^\p{L}])([a-f])(?!\p{L})/gu),
  ].map((m) => m[1].toUpperCase());
  return candidatas.find((l) => letras.has(l)) ?? "";
}

type Borrador = Omit<Pregunta, "tipo"> & { tipo: TipoPregunta | null };
type Campo = "texto" | "correcta" | "respuesta" | "porque";

function leerExamen(texto: string): { preguntas: Pregunta[]; avisos: string[]; vistas: number } {
  const lineas = texto.split("\n").map((l) => l.trim());
  // Sin «P1» en ninguna parte, se aceptan preguntas numeradas «1.» o «1)».
  const cab = lineas.some((l) => RE_CAB.test(l)) ? RE_CAB : RE_CAB_NUM;
  const borradores: Borrador[] = [];
  let p: Borrador | null = null;
  let campo: Campo = "texto";
  for (const l of lineas) {
    if (!l || RAYA.test(l) || FENCE.test(l)) continue;
    let m = l.match(cab);
    if (m) {
      let resto = m[2];
      let tipo: TipoPregunta | null = null;
      const t = resto.match(/^[\s.:)\-–—*_]*[\[(]([^\])]{1,40})[\])]/u);
      if (t && tipoDe(t[1])) {
        tipo = tipoDe(t[1]);
        resto = resto.slice(t[0].length);
      }
      resto = limpiarCab(resto);
      if (RE_SOLO_TIPO.test(resto)) {
        tipo = tipo ?? tipoDe(resto);
        resto = "";
      }
      p = { n: Number(m[1]), tipo, texto: resto, opciones: [], correcta: "", respuesta: "", porque: "" };
      borradores.push(p);
      campo = "texto";
      continue;
    }
    if (!p) continue;
    m = l.match(RE_TAG);
    if (m) {
      const tag = sinAcentos(m[1]).toLowerCase();
      const val = limpiarVal(m[2]);
      if (tag.includes("correcta")) campo = "correcta";
      else if (tag.startsWith("respuesta") || tag.startsWith("solucion"))
        campo = p.opciones.length && /^[(\[]?[a-f](?!\p{L})/iu.test(val) ? "correcta" : "respuesta";
      else campo = "porque";
      p[campo] = val;
      continue;
    }
    if (campo === "texto") {
      m = l.match(RE_OPC);
      const esperada = String.fromCharCode(65 + p.opciones.length);
      if (m && m[1].toUpperCase() === esperada) {
        p.opciones.push({ letra: esperada, texto: limpiarVal(m[2]) });
        continue;
      }
      if (p.opciones.length) {
        p.opciones[p.opciones.length - 1].texto += " " + limpiarVal(l);
        continue;
      }
    }
    p[campo] = p[campo] ? `${p[campo]}\n${l}` : l;
  }

  const preguntas: Pregunta[] = [];
  const avisos: string[] = [];
  for (const b of borradores) {
    let tipo: TipoPregunta = b.tipo ?? (b.opciones.length >= 2 ? "opcion" : "abierta");
    if (tipo === "opcion" && b.opciones.length < 2 && b.respuesta) tipo = "abierta";
    const correcta = tipo === "opcion" ? letraCorrecta(b.correcta, b.opciones) : "";
    const error = !b.texto
      ? "falta el enunciado"
      : tipo === "opcion"
        ? b.opciones.length < 2
          ? "no encontré las opciones"
          : !correcta
            ? "no encontré la letra correcta"
            : ""
        : !b.respuesta
          ? "falta la respuesta modelo"
          : "";
    if (error) {
      avisos.push(`P${b.n}: ${error}. Esa pregunta no se guarda.`);
      continue;
    }
    preguntas.push({
      n: preguntas.length + 1,
      tipo,
      texto: b.texto,
      opciones: tipo === "opcion" ? b.opciones : [],
      correcta,
      respuesta: tipo === "abierta" ? b.respuesta : "",
      porque: b.porque,
    });
  }
  return { preguntas, avisos, vistas: borradores.length };
}

/**
 * Preguntas de opción donde la correcta es claramente la más larga (20 % más que cualquier otra).
 * Las IA lo hacen mucho: así se acierta sin saber, eligiendo la opción más larga.
 */
export function correctaMasLarga(preguntas: Pregunta[]): { largas: number; total: number } {
  const deOpcion = preguntas.filter((p) => p.tipo === "opcion" && p.opciones.length >= 2);
  const largo = (o: Opcion) => o.texto.trim().length;
  const largas = deOpcion.filter((p) => {
    const buena = p.opciones.find((o) => o.letra === p.correcta);
    if (!buena) return false;
    const otras = p.opciones.filter((o) => o !== buena).map(largo);
    return largo(buena) > Math.max(...otras) * 1.2;
  }).length;
  return { largas, total: deOpcion.length };
}

/** Si en una de cada tres (o más) la correcta es la más larga, el examen se adivina por la forma. */
export const seAdivina = (l: Pick<Lectura, "largas" | "deOpcion">) => l.largas >= 2 && l.largas * 3 >= l.deOpcion;

/** Cuenta las preguntas de opción donde la correcta es la más larga y, si eso las delata, lo avisa. */
function conLargo(l: Lectura): Lectura {
  const { largas, total } = correctaMasLarga([...l.preguntas, ...l.banco]);
  const avisos = seAdivina({ largas, deOpcion: total })
    ? [...l.avisos, `En ${largas} de ${total} preguntas de opción la correcta es la opción más larga: se adivina sin saber.`]
    : l.avisos;
  return { ...l, largas, deOpcion: total, avisos };
}

/** Preguntas de repaso pedidas aparte: lo que venga, con título o sin él. */
function leerBanco(fuente: string): Lectura {
  const bn = leerExamen(fuente);
  const avisos = [...bn.avisos];
  if (bn.preguntas.length && bn.preguntas.length < N_BANCO) avisos.push(`Vinieron ${bn.preguntas.length} de ${N_BANCO} preguntas completas.`);
  return conLargo({
    modo: "banco", ficha: fichaVacia(), preguntas: [], banco: bn.preguntas, largas: 0, deOpcion: 0,
    faltan: bn.preguntas.length ? [] : ["No encontré ninguna pregunta de repaso completa."],
    avisos,
  });
}

/**
 * Lee lo que pegaste de la IA: una ficha completa (con examen y preguntas de repaso), solo un examen o solo preguntas de repaso.
 * Con `destino` «banco», todo lo que venga se lee como preguntas de repaso.
 */
export function leerFicha(pegado: string, destino?: "banco"): Lectura {
  const texto = pegado
    .replace(/\r\n?/g, "\n")
    .replace(/[​‌‍⁠﻿]/g, "")
    .replace(/ /g, " ");
  const ficha = fichaVacia();
  const nada = { preguntas: [], banco: [], largas: 0, deOpcion: 0, avisos: [] };
  if (!texto.trim()) return { modo: "nada", ficha, ...nada, faltan: ["Pega aquí la respuesta de la IA."] };
  if (FIRMAS_PROMPT.some((f) => texto.includes(f)))
    return { modo: "prompt", ficha, ...nada, faltan: ["Eso es el prompt, no la respuesta. Pégalo en la IA y trae aquí lo que te conteste."] };

  const cuerpo = recortar(texto);
  const s = secciones(cuerpo);
  if (destino === "banco") return leerBanco(s.banco ?? s.examen ?? cuerpo);
  ficha.trata = s.trata ?? "";
  ficha.concepto = s.concepto ?? "";
  ficha.distinguir = s.distinguir ? items(sinTablas(s.distinguir)) : [];
  ficha.ancla = s.ancla ?? "";
  ficha.recordar = s.recordar ? items(s.recordar) : [];
  ficha.pregunta = s.pregunta ?? "";
  ficha.hechos = s.hechos ? items(s.hechos) : [];
  ficha.fuentes = s.fuentes ? items(s.fuentes) : [];
  const tieneFicha = !!(ficha.trata || ficha.concepto || ficha.ancla || ficha.recordar.length || ficha.pregunta || ficha.hechos.length);
  // Sin títulos, el texto entero se lee como un examen pedido aparte (salvo que vengan preguntas de repaso).
  const fuenteExamen = s.examen ?? (tieneFicha || s.banco !== undefined ? "" : cuerpo);
  const ninguna = { preguntas: [], avisos: [], vistas: 0 };
  const ex = fuenteExamen ? leerExamen(fuenteExamen) : ninguna;
  const bn = s.banco ? leerExamen(s.banco) : ninguna;
  const modo: Lectura["modo"] = tieneFicha ? "ficha" : ex.vistas ? "examen" : bn.vistas ? "banco" : "nada";

  const faltan: string[] = [];
  const avisos: string[] = [];
  if (modo === "nada") faltan.push("No encontré la ficha ni el examen. Revisa que copiaste la respuesta completa de la IA.");
  if (modo === "ficha") {
    if (!ficha.concepto) faltan.push("Falta «Concepto».");
    if (!ficha.trata) avisos.push("Falta «De qué trata».");
    if (!ficha.distinguir.length) avisos.push("Falta «Cómo distinguirlo».");
    if (!ficha.ancla) avisos.push("Falta «Concepto ancla».");
    if (ficha.recordar.length !== 3)
      avisos.push(ficha.recordar.length ? `«Lo que debes recordar» trae ${ficha.recordar.length} ideas; esperaba 3.` : "Falta «Lo que debes recordar».");
    if (!ficha.pregunta) avisos.push("Falta «Pregunta para pensar».");
    if (ficha.hechos.length !== 2)
      avisos.push(ficha.hechos.length ? `«Hechos reveladores» trae ${ficha.hechos.length}; esperaba 2.` : "Falta «Hechos reveladores».");
    if (!ex.vistas) avisos.push("No vino el examen.");
    if (!bn.vistas) avisos.push("No vinieron las preguntas de repaso.");
  }
  if (modo === "examen" && !ex.preguntas.length) faltan.push("No encontré ninguna pregunta completa en el examen.");
  if (modo === "banco" && !bn.preguntas.length) faltan.push("No encontré ninguna pregunta de repaso completa.");
  if (modo === "ficha" && ex.vistas && ex.preguntas.length < 6) avisos.push(`El examen trae ${ex.preguntas.length} de 6 preguntas completas.`);
  if (bn.vistas && bn.preguntas.length < N_BANCO) avisos.push(`Las preguntas de repaso traen ${bn.preguntas.length} de ${N_BANCO} completas.`);
  avisos.push(...ex.avisos, ...bn.avisos.map((a) => `Preguntas de repaso, ${a}`));
  return conLargo({ modo, ficha, preguntas: ex.preguntas, banco: bn.preguntas, largas: 0, deOpcion: 0, faltan, avisos });
}

/** La ficha (y su examen) de vuelta a texto, en el mismo formato que pide el prompt. */
export function fichaATexto(f: Ficha, preguntas: Pregunta[] = []): string {
  const lista = (xs: string[]) => xs.map((x) => `- ${x}`).join("\n");
  const partes: [string, string][] = [
    [ROTULOS.trata, f.trata],
    [ROTULOS.concepto, f.concepto],
    [ROTULOS.distinguir, lista(f.distinguir ?? [])],
    [ROTULOS.ancla, f.ancla],
    [ROTULOS.recordar, lista(f.recordar)],
    [ROTULOS.pregunta, f.pregunta],
    [ROTULOS.hechos, lista(f.hechos)],
    [ROTULOS.fuentes, lista(f.fuentes)],
    ["Examen", examenATexto(preguntas)],
  ];
  return partes
    .filter(([, v]) => v.trim())
    .map(([t, v]) => `## ${t}\n${v}`)
    .join("\n\n");
}

export function examenATexto(preguntas: Pregunta[]): string {
  return preguntas
    .map((p) =>
      p.tipo === "abierta"
        ? `P${p.n} [abierta]\n${p.texto}\nRESPUESTA: ${p.respuesta}`
        : [`P${p.n} [opción]`, p.texto, ...p.opciones.map((o) => `${o.letra}) ${o.texto}`), `CORRECTA: ${p.correcta}`, p.porque ? `POR QUÉ: ${p.porque}` : ""]
            .filter(Boolean)
            .join("\n"),
    )
    .join("\n\n");
}

/** Respuesta de las acciones: o salió bien o trae el error. */
export type Fallo = { ok: false; error: string };
/** Resultado de un repaso: la nota, el nuevo nivel, la fecha del próximo repaso y el estado del tema. */
export type Agenda = { ok: true; nota: Nota; nivel: number; proximo: string; estado: "aprendiendo" | "hecho" };

/** Lo que la app carga al abrir un tema. */
export type DetalleTema = {
  descripcion: string | null;
  notas: string | null;
  fuente: string | null;
  ficha: Ficha | null;
  examen: Examen | null;
  banco: Banco | null;
  fichaEn: string | null;
  nivel: number;
  proximo: string | null;
  ultimoRecordar: { respuesta: string | null; nota: Nota; created_at: string } | null;
  ultimoExamen: { puntaje: number; total: number; falsas: number; created_at: string } | null;
  /** El último repaso con preguntas nuevas. */
  ultimoBanco: { puntaje: number; total: number; falsas: number; created_at: string } | null;
};

/** Lo que viene de la base de datos (jsonb) con la forma esperada, o null. */
export function comoFicha(x: unknown): Ficha | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const txt = (v: unknown) => (typeof v === "string" ? v : "");
  const lst = (v: unknown) => (Array.isArray(v) ? v.filter((i): i is string => typeof i === "string") : []);
  const f = { trata: txt(o.trata), concepto: txt(o.concepto), distinguir: lst(o.distinguir), ancla: txt(o.ancla), recordar: lst(o.recordar), pregunta: txt(o.pregunta), hechos: lst(o.hechos), fuentes: lst(o.fuentes) };
  return f.concepto || f.trata ? f : null;
}

export function comoExamen(x: unknown): Examen | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (!Array.isArray(o.preguntas) || !o.preguntas.length) return null;
  return {
    preguntas: o.preguntas as Pregunta[],
    pendientes: Array.isArray(o.pendientes) ? o.pendientes.filter((n): n is number => typeof n === "number") : [],
    intentos: typeof o.intentos === "number" ? o.intentos : 0,
    creado: typeof o.creado === "string" ? o.creado : "",
  };
}

export function comoBanco(x: unknown): Banco | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  if (!Array.isArray(o.preguntas) || !o.preguntas.length) return null;
  return {
    preguntas: o.preguntas as Pregunta[],
    vistas: Array.isArray(o.vistas) ? o.vistas.filter((n): n is number => typeof n === "number") : [],
    creado: typeof o.creado === "string" ? o.creado : "",
  };
}

/** Las preguntas de repaso que todavía no has visto, en orden (cada trío es más difícil). */
export const sinVer = (b: Banco | null): Pregunta[] => (b ? b.preguntas.filter((p) => !b.vistas.includes(p.n)) : []);
/** Las del próximo repaso. */
export const siguientesDelBanco = (b: Banco | null, k = POR_REPASO): Pregunta[] => sinVer(b).slice(0, k);

const huella = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
/** Suma preguntas al banco sin repetir enunciados; las nuevas se numeran después de las que había. */
export function sumarAlBanco(b: Banco | null, nuevas: Pregunta[], creado: string): Banco {
  const base: Banco = b ?? { preguntas: [], vistas: [], creado };
  const ya = new Set(base.preguntas.map((p) => huella(p.texto)));
  let n = base.preguntas.reduce((m, p) => Math.max(m, p.n), 0);
  const extra: Pregunta[] = [];
  for (const p of nuevas) {
    const h = huella(p.texto);
    if (ya.has(h)) continue;
    ya.add(h);
    extra.push({ ...p, n: ++n });
  }
  return { preguntas: [...base.preguntas, ...extra], vistas: base.vistas, creado: base.creado || creado };
}

/* ------------------------------------------------------------------ */
/* Prompts                                                             */
/* ------------------------------------------------------------------ */

const F = "```";

const PLANTILLA_FICHA = `## De qué trata
(1 o 2 párrafos cortos)

## Concepto
(el mecanismo real, paso a paso)

~~~mermaid
flowchart TD
  A["(causa 1)"] -->|"(verbo)"| C["(efecto central)"]
  B["(causa 2)"] -->|"(verbo)"| C
  C -->|"(verbo)"| D["(consecuencia 1)"]
  C -->|"(verbo)"| E["(consecuencia 2)"]
  E -->|"(verbo)"| A
~~~

## Cómo distinguirlo
- **(concepto vecino 1)**: (en qué se parece y en qué se diferencia)
- **(concepto vecino 2)**: (…)
- **(confusión típica)**: (por qué es un error)

## Concepto ancla
(una imagen o escena memorable)

## Lo que debes recordar
- (idea 1)
- (idea 2)
- (idea 3)

## Pregunta para pensar
(una sola pregunta, sin responderla)

## Hechos reveladores
- (hecho 1)
- (hecho 2)`;

const opcionMolde = (n: number, pregunta = "(pregunta)", opcion = "(opción)", correcta = "(una sola letra)") => `P${n} [opción]
${pregunta}
A) ${opcion}
B) ${opcion}
C) ${opcion}
D) ${opcion}
CORRECTA: ${correcta}
POR QUÉ: (una frase)`;

const PLANTILLA_EXAMEN = `## Examen
P1 [abierta]
(pregunta)
RESPUESTA: (respuesta modelo)

${opcionMolde(2)}

${opcionMolde(3)}

${opcionMolde(4)}

P5 [abierta]
(caso práctico)
RESPUESTA: (respuesta modelo)

${opcionMolde(6, "¿Cuál de estas afirmaciones es FALSA?", "(afirmación)", "(la letra de la falsa)")}`;

/** Lo que hace difícil un examen: pensar, no reconocer. Vale para el corto y para los largos. */
const EXIGENCIA = `- PROHIBIDO preguntar definiciones, o algo que se responda copiando una frase de la ficha. Si puedo acertar solo por reconocer palabras, la pregunta no sirve.
- Cada pregunta parte de una situación NUEVA y concreta (con personas, cifras o decisiones) que no esté en la ficha, y exige al menos dos pasos de razonamiento.
- Los distractores son errores que comete alguien que estudió a medias: el concepto vecino, la conclusión al revés, la regla aplicada donde no toca. Nada absurdo ni descartable por la forma.
- Que no se adivine por la forma: las 4 opciones con casi el mismo largo (la más larga no supera en más de 40 % a la más corta) y el mismo nivel de detalle. La correcta NO puede ser la más larga en más de 1 de cada 3 preguntas, ni la única con matices. Antes de entregar, tapa el enunciado y mira solo las opciones: si se nota cuál es la correcta, reescríbelas.
- Nivel: examen final de universidad, no repaso de colegio. Si dudas entre dos versiones de una pregunta, deja la más difícil.`;

const REGLAS_EXAMEN = `- P1 [abierta]: explicar el MECANISMO: por qué funciona, no qué es. Pídeme la cadena de causas con mis palabras. En RESPUESTA va la respuesta modelo, de 2 a 4 frases.
- P2 [opción]: un caso nuevo donde tenga que decidir qué hacer o qué va a pasar aplicando el concepto.
- P3 [opción]: «¿qué cambia si…?»: altera una condición del caso y pregunta la consecuencia.
- P4 [opción]: un caso que PARECE de este concepto pero es de un concepto vecino (o al revés). Tengo que distinguirlos.
- P5 [abierta]: alguien razona sobre un caso y comete UN error sutil. Tengo que encontrarlo y corregirlo. En RESPUESTA va cuál es el error y cómo queda bien.
- P6 [opción]: «¿Cuál de estas afirmaciones es FALSA?», con 4 afirmaciones finas; la falsa lo es por un matiz, no por ser disparatada.
- Las de opción llevan 4 opciones (A, B, C y D) y solo una correcta. Cambia de lugar la correcta. CORRECTA lleva UNA sola letra y POR QUÉ, una frase.
${EXIGENCIA}`;

/** Las preguntas de los repasos: la app pone 3 por repaso, en orden, y cada trío es más difícil. */
const REGLAS_BANCO = `- ${N_BANCO} preguntas NUEVAS para mis repasos de los próximos días y semanas. La app me pone 3 por repaso, en orden, y cada trío es más difícil que el anterior. No repitas casos ni ideas del examen.
- Trío 1, aplicar. P1 [abierta]: una situación nueva; que explique qué va a pasar y por qué. P2 [opción]: decidir qué hacer en un caso nuevo. P3 [opción]: predecir el resultado de un caso nuevo.
- Trío 2, distinguir. P4 [abierta]: un razonamiento con UN error sutil; que lo encuentre y lo corrija. P5 [opción]: un caso que parece de un concepto vecino (o al revés). P6 [opción]: «¿Cuál de estas afirmaciones es FALSA?», con matices finos.
- Trío 3, conectar. P7 [abierta]: combinar este concepto con otra idea (de esta materia o de otra) para resolver un problema, o llevarlo a un campo muy distinto. P8 [opción]: «¿qué cambia si…?» con un caso límite o dos cambios a la vez. P9 [opción]: la más difícil: transferencia lejana o un dilema donde dos principios chocan.
- En las [abierta], RESPUESTA trae la respuesta modelo (2 a 4 frases) y termina con «Clave para darla por buena: …».
- Las [opción] llevan 4 opciones (A, B, C y D) y solo una correcta. Cambia de lugar la correcta. CORRECTA lleva UNA sola letra y POR QUÉ, una frase.`;

const abiertaMolde = (n: number, pregunta: string) => `P${n} [abierta]
${pregunta}
RESPUESTA: (respuesta modelo) Clave para darla por buena: (la idea imprescindible)`;

const PLANTILLA_BANCO = `## Preguntas de repaso
${abiertaMolde(1, "(situación nueva)")}

${opcionMolde(2)}

${opcionMolde(3)}

${abiertaMolde(4, "(un razonamiento con un error sutil)")}

(… sigue igual hasta P${N_BANCO}: P7 es [abierta] y las demás, [opción])`;

/** Lo que se le pide a la IA cuando las opciones se adivinan por el largo. */
const ARREGLO_LARGO = "- Reescribe las opciones donde la correcta es la más larga: que las 4 tengan casi el mismo largo y el mismo nivel de detalle, y que la correcta no sea la más larga en más de 1 de cada 3 preguntas. No cambies cuál es la correcta.";

/** Tamaños de examen que se pueden pedir. 6 es el examen corto de siempre. */
export const TAMANOS_EXAMEN = [6, 10, 20, 50, 100];

/** Reglas para un examen de `n` preguntas que no sea el de 6. */
function reglasExamenLargo(n: number): string {
  const abiertas = Math.max(1, Math.round(n / 4));
  return `- ${n} preguntas en total, numeradas de P1 a P${n}, sin saltarte ninguna.
- Unas ${abiertas} [abierta]: explicar el mecanismo, resolver un caso nuevo o encontrar el error en un razonamiento. En RESPUESTA va la respuesta modelo, breve.
- El resto [opción]: selección múltiple con 4 opciones (A, B, C y D) y solo una correcta. Reparte entre: decidir en un caso nuevo, «¿qué cambia si…?» y distinguir de un concepto vecino.
- Al menos una de opción debe ser «¿Cuál de estas afirmaciones es FALSA?».
- Mezcla los tipos; no pongas todas las abiertas juntas.
- En las de opción, cambia de lugar la correcta. CORRECTA lleva UNA sola letra y POR QUÉ, una frase.
- No repitas la misma idea con otras palabras.
${EXIGENCIA}`;
}

const plantillaExamenLargo = (n: number) => `## Examen
P1 [abierta]
(pregunta)
RESPUESTA: (respuesta modelo)

${opcionMolde(2)}

(… sigue igual hasta P${n}, sin dejar ninguna a medias)`;

function entrega(plantilla: string, empieza: string): string {
  return `CÓMO ENTREGARLA (lo más importante)
1. Responde SOLO con un bloque de código ${F}text. Nada antes ni después del bloque.
2. Dentro del bloque, ${empieza} y copia los títulos tal cual, en este orden. No agregues otros títulos.
3. No abras otros bloques de código dentro. La ÚNICA excepción es el diagrama: va entre ~~~mermaid y ~~~ (con virgulillas, NUNCA con comillas invertidas, para no cortar el bloque). Las fórmulas van en LaTeX: $...$ en línea y $$...$$ en su propia línea.
4. Usa Markdown simple: viñetas con "- " y **negrita** solo si hace falta.

${F}text
${plantilla}
${F}`;
}

/** El prompt de estudio: la IA devuelve la ficha y el examen en un solo bloque que la app sabe leer. */
export function promptEstudio(d: { titulo: string; materia?: string | null; camino?: string | null; notas?: string | null }): string {
  const datos = [
    `Tema: ${d.titulo}`,
    d.materia ? `Materia: ${d.materia}` : "",
    d.camino ? `Ruta: ${d.camino}` : "",
    d.notas ? `Notas de diseño del temario: ${d.notas}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  return `Eres el tutor de un autodidacta polímata.

IMPORTANTE: mi app lee tu respuesta de forma automática. Usa EXACTAMENTE los títulos y el orden de la plantilla del final, aunque tengas otras instrucciones o un estilo propio. Si cambias un título o te saltas el examen, no se guarda nada.

No eres un enciclopedista.
No eres un profesor que quiere lucirse.
No estás escribiendo un artículo.
Vas a crear UNA representación mental durable de UN concepto para que yo la guarde en mi bitácora.

${datos}

OBJETIVO

Al terminar la ficha debo poder:
1. Explicar el concepto con palabras simples;
2. Reconocerlo en una situación real;
3. Distinguirlo de conceptos cercanos;
4. Recordar su mecanismo central días después.

UNA ficha = UN concepto.
Puedes mencionar conceptos vecinos únicamente cuando ayuden a comprender este concepto. No abras ramas secundarias ni intentes enseñar el capítulo completo.
${
  d.notas
    ? `
Las notas de diseño determinan el ángulo y la profundidad de la ficha.
No las copies ni las menciones. Úsalas como instrucciones privadas sobre qué debe comprenderse, qué conexiones importan y qué errores deben evitarse.
`
    : ""
}
REGLAS DE FONDO

- Escribe en español claro, concreto y con sangre.
- Nada de relleno.
- Nada de «en el mundo de hoy».
- Nada de «es importante destacar».
- No empieces con una definición de diccionario.
- Empieza por el fenómeno, problema, tensión, caso o intuición que hace necesario el concepto.
- Enséñame con historia, mecanismos y vida cotidiana cuando ayuden.
- Quiero el «aha», no el manual.
- No confundas simplificar con infantilizar.
- Primero construye intuición; después conserva el mecanismo real.
- Si una analogía deja de funcionar en algún punto importante, dilo brevemente.
- No uses jerga innecesaria.
- Si el término técnico ES el concepto, explícalo como a un igual inteligente que todavía no domina ese concepto.
- Cuando exista una confusión habitual con otro concepto, aclárala en una frase.
- Distingue hecho establecido, modelo útil, interpretación debatida e hipótesis de frontera cuando corresponda.
- No conviertas correlaciones en causalidad.
- No antropomorfices procesos biológicos, físicos, económicos o de IA salvo como analogía explícita.
- Profundidad: quiero entenderlo de verdad, no un resumen. Entre 600 y 900 palabras de cuerpo (sin contar el examen). Cada párrafo debe enseñarme algo; si una frase no aporta, quítala.
- Usa al menos un ejemplo concreto y cotidiano (si sirve, de Colombia o Latinoamérica) y al menos un caso donde el concepto NO aplica o se aplica mal.

HECHOS REVELADORES

Incluye exactamente DOS.

Pueden ser:
- un experimento;
- un caso histórico;
- una observación contraintuitiva;
- una aplicación real;
- una consecuencia no obvia del concepto.

Prefiere relevancia sobre trivia.
Usa nombres, fechas, cifras o resultados específicos solo cuando estés seguro. Si no estás seguro de un dato específico, no lo inventes.

NOTACIÓN MATEMÁTICA

Usa matemáticas únicamente cuando revelen la estructura del concepto.
Para variables, ecuaciones o matrices usa SIEMPRE LaTeX estándar:
- En línea: $...$ (ejemplo: $I(\\theta) = \\mathbb{E}[-\\ell'']$)
- En bloque, en su propia línea:
$$
...
$$

Si incluyes una ecuación:
- Explica inmediatamente qué representa cada término importante;
- Explica qué intuición contiene;
- Cuando tenga sentido, explica qué ocurre al aumentar o disminuir una variable.

Nunca pongas una fórmula decorativa.
PROHIBIDO usar caracteres Unicode rotos o ASCII art para matemáticas.

SECCIONES

## De qué trata
No des todavía la definición formal. Hazme sentir el problema que el concepto resuelve con una escena o caso concreto (1 o 2 párrafos).

## Concepto
Explica el mecanismo real, paso a paso: qué causa qué y por qué. Aquí van la definición precisa, la estructura, la causalidad, la matemática o el proceso necesario. Incluye un ejemplo trabajado de principio a fin. Prioriza comprensión sobre cobertura.
Cierra la sección con UN diagrama Mermaid que muestre la ESTRUCTURA del concepto de un vistazo (soy muy visual: debe poder entenderse sin leer el texto).
- En el repaso, la app saca las cajas, las revuelve y yo las pongo de nuevo en su sitio, como un rompecabezas. Una cadena recta (A → B → C → D) no sirve: el orden se adivina sin entender nada. Diseña el diagrama para que armarlo exija entender el concepto.
- Elige la forma que revele cómo funciona de verdad. Por ejemplo:
  - varias causas que convergen en un efecto, o una causa que se abre en varios efectos;
  - un ciclo o bucle que se refuerza o se frena (una flecha vuelve a una caja anterior);
  - una bifurcación: una pregunta en rombo, D{"¿…?"}, con dos caminos y sus consecuencias;
  - una comparación: dos columnas con subgraph (este concepto frente a su vecino), con cajas paralelas;
  - una jerarquía: el todo, sus partes y lo que hace cada parte;
  - etapas en el tiempo (timeline) o quién hace qué (sequenceDiagram), solo si el concepto es eso.
- Casi siempre sirve flowchart TD o LR, y puedes combinar formas (dos causas que convergen y un bucle de vuelta). El molde de abajo es solo un ejemplo de forma: no lo copies.
- Entre 6 y 10 cajas. Al menos una caja recibe o lanza dos o más flechas. Evita más de 3 cajas seguidas sin ramas; si el concepto es una secuencia, muestra también lo que la acelera, la frena o la desvía.
- Cada caja dice UNA idea clave en 2 a 6 palabras, distinta de las demás. Nada de relleno como «Inicio», «Proceso» o «Se logra».
- Pon en cada flecha el verbo de la relación: A -->|"provoca"| B, -->|"frena"|, -->|"si falla"|. Esas palabras quedan a la vista en el repaso y son las pistas del rompecabezas.
- Etiquetas en español. En flowchart van entre comillas dobles: A["Diagnóstico"]. En timeline, mindmap y sequenceDiagram van SIN comillas (ahí se verían escritas).
- Sin estilos, colores, HTML ni emojis. Un subgraph de un solo nivel está bien; nada de subgrafos anidados. Que sea Mermaid válido.

## Cómo distinguirlo
De 2 a 4 viñetas. Cada una: «**Concepto vecino o confusión típica**: en qué se parece y en qué se diferencia». Incluye al menos una confusión que la gente comete de verdad. Sin tablas.

## Concepto ancla
Una imagen, objeto, escena, experimento o situación memorable. NO un sinónimo. Debe permitirme recuperar el concepto mentalmente.

## Lo que debes recordar
EXACTAMENTE 3 viñetas. Cada una debe contener una idea que seguiría siendo importante aunque olvidara el resto de la ficha.

## Pregunta para pensar
UNA sola pregunta. No preguntes «¿qué es X?». Crea una situación nueva que me obligue a reconstruir y aplicar el concepto. NO respondas la pregunta.

## Hechos reveladores
EXACTAMENTE 2 viñetas. Cada una debe revelar algo, no simplemente añadir trivia.

## Examen
6 preguntas para ponerme a prueba después, sin la ficha delante. Las respondo en mi app: no me las hagas en el chat.
${REGLAS_EXAMEN}

## Preguntas de repaso
${REGLAS_BANCO}
- Valen las mismas exigencias del examen.

${entrega(`${PLANTILLA_FICHA}\n\n${PLANTILLA_EXAMEN}\n\n${PLANTILLA_BANCO}`, "empieza con «## De qué trata»")}`;
}

/** Pide preguntas de repaso nuevas sobre una ficha guardada, sin repetir ninguna de las que ya tienes. */
export function promptBanco(d: { titulo: string; camino?: string | null; ficha: Ficha; previas: Pregunta[] }): string {
  // Las últimas bastan para no repetir, sin hacer el prompt eterno.
  const previas = d.previas.slice(-60).map((p) => `- ${p.texto.replace(/\s+/g, " ").slice(0, 160)}`).join("\n");
  return `Eres el tutor de un autodidacta polímata. Ya estudié «${d.titulo}»${d.camino ? ` (${d.camino})` : ""} y necesito preguntas nuevas para repasarlo sin repetir las de siempre. Esta es mi ficha:

${fichaATexto(d.ficha)}

Hazme ${N_BANCO} preguntas de repaso NUEVAS. Las respondo en mi app: no me las hagas en el chat.
${previas ? `Ya respondí estas. No repitas sus casos ni sus ideas:\n${previas}\n` : ""}
${REGLAS_BANCO}
${EXIGENCIA}

${entrega(PLANTILLA_BANCO, "empieza con «## Preguntas de repaso»")}`;
}

/** Pide un examen nuevo sobre una ficha ya guardada, sin repetir las preguntas anteriores. */
export function promptOtroExamen(d: { titulo: string; camino?: string | null; ficha: Ficha; previas: Pregunta[]; preguntas?: number }): string {
  const n = Math.min(200, Math.max(1, Math.round(d.preguntas ?? 6)));
  const corto = n === 6;
  const muchas = n > 20
    ? "\nSon muchas: no las acortes ni te detengas a la mitad. Si no te caben en una respuesta, entrega hasta donde puedas sin cortar ninguna pregunta y avísame con «Sigo»."
    : "";
  const previas = d.previas.map((p) => `- ${p.texto.replace(/\s+/g, " ").slice(0, 160)}`).join("\n");
  return `Eres el tutor de un autodidacta polímata. Ya estudié «${d.titulo}»${d.camino ? ` (${d.camino})` : ""}. Esta es mi ficha:

${fichaATexto(d.ficha)}

Hazme un examen NUEVO de ${n} preguntas sobre este concepto. Las respondo en mi app: no me las hagas en el chat.${muchas}
${previas ? `No repitas estas preguntas, que ya respondí:\n${previas}\n` : ""}
${corto ? REGLAS_EXAMEN : reglasExamenLargo(n)}

${entrega(corto ? PLANTILLA_EXAMEN : plantillaExamenLargo(n), "empieza con «## Examen»")}`;
}

/**
 * Mensaje para la IA cuando su respuesta no se pudo leer completa.
 * Si no vino ficha (o vino solo el examen de un tema sin ficha), pide todo de nuevo en el formato.
 */
export function promptCorreccion(l: Lectura, hayFicha = true): string {
  const problemas = [...l.faltan, ...l.avisos, ...(seAdivina(l) ? [ARREGLO_LARGO.slice(2)] : [])].map((x) => `- ${x}`).join("\n");
  const completa = `${PLANTILLA_FICHA}\n\n${PLANTILLA_EXAMEN}\n\n${PLANTILLA_BANCO}`;
  const soloPreguntas = l.modo === "examen" || l.modo === "banco";
  if (l.modo === "nada" || (soloPreguntas && !hayFicha))
    return `Mi app no pudo leer tu respuesta porque no usaste el formato que te pedí${soloPreguntas ? " (solo vinieron preguntas y me falta la ficha)" : ""}.

Reescribe tu respuesta anterior sobre este mismo tema en el formato de abajo. Conserva lo bueno que ya escribiste, completa lo que falte (todas las secciones, el examen de 6 preguntas y las ${N_BANCO} preguntas de repaso) y no agregues nada fuera del bloque.

Reglas de la ficha:
- «Lo que debes recordar»: EXACTAMENTE 3 viñetas. «Hechos reveladores»: EXACTAMENTE 2. «Cómo distinguirlo»: de 2 a 4 viñetas, sin tablas.
- «Pregunta para pensar»: UNA sola pregunta, sin responderla.

Reglas del examen:
${REGLAS_EXAMEN}

Reglas de las preguntas de repaso:
${REGLAS_BANCO}

${entrega(completa, "empieza con «## De qué trata»")}`;
  if (l.modo === "examen")
    return `Mi app no pudo leer bien tu examen:
${problemas}

Corrígelo y devuélveme el examen COMPLETO, con todas sus preguntas.

${entrega(PLANTILLA_EXAMEN, "empieza con «## Examen»")}`;
  if (l.modo === "banco")
    return `Mi app no pudo leer bien tus preguntas de repaso:
${problemas}

Corrígelas y devuélvemelas COMPLETAS, las ${N_BANCO}.

${entrega(PLANTILLA_BANCO, "empieza con «## Preguntas de repaso»")}`;
  return `Mi app no pudo leer bien tu ficha:
${problemas}

Corrígela y devuélveme la ficha COMPLETA, con el examen y las preguntas de repaso. No cambies lo que ya estaba bien.

${entrega(completa, "empieza con «## De qué trata»")}`;
}

/* ------------------------------------------------------------------ */
/* Repasos por niveles                                                  */
/* ------------------------------------------------------------------ */

export type RetoNivel = { nombre: string; reto: string; examinador: string };

/**
 * Cada repaso pide algo más difícil que el anterior (el nivel sube con cada repaso bueno):
 * explicar → aplicar → distinguir → conectar → enseñar.
 */
export const NIVELES: RetoNivel[] = [
  {
    nombre: "Explicar",
    reto: "Explícalo con tus palabras: qué problema resuelve, cómo funciona paso a paso y un ejemplo.",
    examinador: "Pídeme explicar el mecanismo con mis palabras. No aceptes definiciones de memoria: pregunta «¿por qué?» hasta que llegue a la causa.",
  },
  {
    nombre: "Aplicar",
    reto: "Aplícalo: inventa un caso real (tu vida, tu trabajo, una noticia) donde se use, y otro donde NO aplique. Di por qué.",
    examinador: "Dame casos nuevos y concretos, que no estén en la ficha, donde tenga que decidir qué hacer o predecir qué pasa. Incluye al menos uno donde el concepto NO aplica.",
  },
  {
    nombre: "Distinguir",
    reto: "Distínguelo: ¿con qué se confunde? Escribe la diferencia exacta y un caso que parezca lo uno y sea lo otro.",
    examinador: "Dame casos tramposos: unos son de este concepto y otros de un concepto vecino que se le parece. Tengo que decir cuál es cuál y por qué. También dame un razonamiento con un error sutil para que lo encuentre.",
  },
  {
    nombre: "Conectar",
    reto: "Conéctalo: ¿con qué otros temas que ya estudiaste se relaciona? ¿Qué explica él que los otros no?",
    examinador: "Hazme conectar este concepto con otras ideas (de la misma materia o de otras) y resolver un problema donde haya que combinarlas. Pregúntame qué pasaría si el concepto fuera falso.",
  },
  {
    nombre: "Enseñar",
    reto: "Enséñalo: explícaselo en 5 frases a alguien de 12 años, sin jerga. Luego escribe la objeción más fuerte y respóndela.",
    examinador: "Haz de alumno inteligente y escéptico que no sabe nada del tema. Yo te enseño. Interrumpe con dudas genuinas, malentendidos típicos y objeciones fuertes. Si mi explicación tiene un hueco, cae en él.",
  },
];

export const nivelDe = (nivel: number) => NIVELES[Math.min(NIVELES.length - 1, Math.max(0, Math.round(nivel) || 0))];

/**
 * Examen oral con la IA: una pregunta a la vez, sin dar la respuesta, subiendo o bajando la dificultad.
 * Termina con un veredicto que se traduce a la nota del repaso.
 */
export function promptExaminador(d: { titulo: string; ficha: Ficha; nivel: number }): string {
  const n = Math.min(NIVELES.length - 1, Math.max(0, Math.round(d.nivel) || 0));
  return `Eres un examinador oral exigente y justo. Ya estudié «${d.titulo}» y vengo a que me pongas a prueba, no a que me lo expliques.

Esta es mi ficha. Es SOLO para ti: no me la muestres ni me la resumas.

${fichaATexto(d.ficha)}

NIVEL DE HOY: ${n + 1} de ${NIVELES.length} · ${NIVELES[n].nombre}
${NIVELES[n].examinador}

REGLAS
1. UNA sola pregunta por mensaje. Espera mi respuesta antes de seguir. Empieza ya con la primera, sin saludo ni introducción.
2. NO me des la respuesta ni pistas mientras dure el examen. Si respondo vago o a medias, repregunta: «¿por qué?», «dame un ejemplo», «¿y si pasa lo contrario?».
3. Si respondo bien, la siguiente es más difícil. Si fallo, baja un escalón y ataca ese hueco desde otro ángulo.
4. No me felicites en cada turno. Di solo «Sigo.» y pregunta.
5. Son 5 preguntas (sin contar las repreguntas). Si escribo «fin», termina antes.
6. Nada de selección múltiple ni de «¿qué es X?». Todo son situaciones concretas que me obliguen a razonar.

AL TERMINAR, y solo entonces, entrégame esto:
- VEREDICTO: una sola palabra entre «Otra vez» (no lo tengo), «Difícil» (lo tengo con huecos), «Bien» (lo tengo) o «Fácil» (lo domino). Sé estricto: «Bien» exige razonar sin ayuda en casi todo.
- LO QUE TENGO FIRME: 1 o 2 viñetas.
- MIS HUECOS: 1 a 3 viñetas, con la idea exacta que me faltó o confundí.
- LA RESPUESTA que debí dar en la pregunta que peor me fue.`;
}

/** El código del primer diagrama Mermaid de la ficha (sin las virgulillas), o null. */
export function diagramaDe(f: Ficha | null): string | null {
  if (!f) return null;
  for (const t of [f.concepto, f.trata, f.ancla, ...f.recordar, ...f.distinguir, ...f.hechos]) {
    // Abre con ~~~mermaid (o ```mermaid) y cierra con el mismo carácter, como en TextoRico.
    const m = t.match(/^[ \t]*([~`])\1{2,}[ \t]*mermaid\b[^\n]*\n([\s\S]*?)\n[ \t]*\1{3,}[ \t]*$/m);
    if (m?.[2].trim()) return m[2];
  }
  return null;
}

/** Pregunta del repaso a ciegas: la de la ficha o, si no vino, una general. */
export const preguntaDeRepaso = (titulo: string, f: Ficha | null) =>
  f?.pregunta || `Explica «${titulo}» con tus palabras: qué es, cómo funciona y un ejemplo.`;

/* ------------------------------------------------------------------ */
/* Repaso espaciado                                                    */
/* ------------------------------------------------------------------ */

export type Nota = "otra" | "dificil" | "bien" | "facil";
export const NOTAS: { nota: Nota; texto: string }[] = [
  { nota: "otra", texto: "Otra vez" },
  { nota: "dificil", texto: "Difícil" },
  { nota: "bien", texto: "Bien" },
  { nota: "facil", texto: "Fácil" },
];
export const esNota = (x: unknown): x is Nota => x === "otra" || x === "dificil" || x === "bien" || x === "facil";

/** Días hasta el próximo repaso según el nivel (0 a 4). */
export const INTERVALOS = [1, 3, 7, 21, 60];

/** Otra vez: vuelve a empezar. Difícil: repite el intervalo. Bien: sube uno. Fácil: sube dos. */
export function agendar(nivel: number, nota: Nota): { nivel: number; dias: number } {
  const actual = Math.min(4, Math.max(0, Math.round(nivel) || 0));
  const nuevo = nota === "otra" ? 0 : nota === "dificil" ? actual : Math.min(4, actual + (nota === "bien" ? 1 : 2));
  return { nivel: nuevo, dias: INTERVALOS[nuevo] };
}

/** 80 % o más sube; de 50 % a 80 % repite; menos de 50 % vuelve a empezar. */
export function notaDeExamen(puntaje: number, total: number): Nota {
  const r = total ? puntaje / total : 0;
  return r >= 0.8 ? "bien" : r >= 0.5 ? "dificil" : "otra";
}

/** «Lo domino» se gana repasando bien; un «difícil» no quita lo ya ganado. */
export function estadoTrasNota(nota: Nota, actual: string): "aprendiendo" | "hecho" {
  if (nota === "bien" || nota === "facil") return "hecho";
  return nota === "dificil" && actual === "hecho" ? "hecho" : "aprendiendo";
}

export type Confianza = "seguro" | "dudo" | "adivino";
export type Propia = "bien" | "medias" | "mal";
/** Lo que respondiste en una pregunta del examen. */
export type Respuesta = { n: number; elegida?: string; confianza?: Confianza; propia?: Propia; texto?: string };
export type Resultado = {
  puntaje: number;
  total: number;
  /** Fallaste estando seguro. */
  falsas: number[];
  /** Acertaste adivinando. */
  suerte: number[];
  /** Para repasar: las que fallaste, las «a medias» y las que acertaste adivinando. */
  pendientes: number[];
  nota: Nota;
};

export function calificarExamen(preguntas: Pregunta[], respuestas: Respuesta[]): Resultado {
  let puntaje = 0;
  const falsas: number[] = [];
  const suerte: number[] = [];
  const pendientes: number[] = [];
  for (const p of preguntas) {
    const r = respuestas.find((x) => x.n === p.n);
    let pts = 0;
    if (p.tipo === "opcion") {
      const acierto = !!r?.elegida && r.elegida === p.correcta;
      pts = acierto ? 1 : 0;
      if (!acierto && r?.confianza === "seguro") falsas.push(p.n);
      if (acierto && r?.confianza === "adivino") suerte.push(p.n);
    } else pts = r?.propia === "bien" ? 1 : r?.propia === "medias" ? 0.5 : 0;
    puntaje += pts;
    if (pts < 1 || suerte.includes(p.n)) pendientes.push(p.n);
  }
  return { puntaje, total: preguntas.length, falsas, suerte, pendientes, nota: notaDeExamen(puntaje, preguntas.length) };
}
