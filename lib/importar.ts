import { CATEGORIAS_GASTO, CATEGORIAS_INGRESO } from "./constantes";

/** Un movimiento leído del texto que devuelve la IA. */
export type MovImportado = {
  fecha: string;
  tipo: "gasto" | "ingreso" | "transferencia" | "reverso";
  monto: number;
  concepto: string;
  categoria: string;
  subcategoria: string | null;
  comentario: string | null;
};

export type ResultadoLectura = { movimientos: MovImportado[]; errores: { linea: number; texto: string; motivo: string }[] };

/**
 * La cuenta sale del inicio del comentario: «Nequi», «Nu a 3 meses», «Nequi → Nu».
 * Una cuenta en dólares solo se asigna si el comentario trae el monto en dólares («ARQ US$100»).
 */
export function cuentaDeComentario(comentario: string | null, tipo: string, cuentas: { id: string; nombre: string; moneda: string }[]) {
  const sin = { cuenta_id: null as string | null, destino_id: null as string | null, monto_original: null as number | null };
  if (!comentario) return sin;
  const usd = comentario.match(/(?:US\$|USD)\s*([\d.,]+)/i);
  const montoUsd = usd ? leerMonto(usd[1]) : 0;
  const pesosCop = cuentas.filter((c) => c.moneda === "COP" || montoUsd > 0);
  const escapar = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const buscar = (t: string) => pesosCop.find((c) => new RegExp(`^${escapar(c.nombre)}(?![\\p{L}\\d])`, "iu").test(t.trim()));
  const [a, b] = comentario.split(/\s*(?:→|->)\s*/);
  const origen = buscar(a);
  if (!origen) return sin;
  const destino = tipo === "transferencia" && b ? buscar(b) : undefined;
  const ids = { cuenta_id: origen.id, destino_id: destino && destino.id !== origen.id ? destino.id : null };
  const tocaUsd = [origen, ids.destino_id ? destino : undefined].some((c) => c?.moneda === "USD");
  return { ...ids, monto_original: tocaUsd ? montoUsd : null };
}

/** Prompt para pegar junto a los pantallazos en cualquier IA (ChatGPT, Gemini, Claude…). */
export function promptPantallazos(hoy: string, cuentas: string[] = ["Nequi", "Nu"]) {
  return `Eres mi asistente contable. Te paso pantallazos de mi banco o billetera (Nequi, Nu, Bancolombia, recibos…).
Lee TODOS los movimientos de dinero que se vean y devuélvelos en el formato de abajo, sin nada más.

FORMATO (una línea por movimiento, separado por " | "):
fecha | tipo | monto | concepto | categoría | subcategoría | comentario

REGLAS
- fecha: AAAA-MM-DD. Hoy es ${hoy}; si el pantallazo no dice el año, usa el más reciente que no sea futuro. "Hoy" y "ayer" se convierten a fecha real.
- tipo: gasto, ingreso, transferencia o reverso (devolución de una compra).
  Transferencia = plata que pasa entre MIS cuentas (ej. pagar la tarjeta Nu desde Nequi) o un envío a una persona cuya finalidad no sé.
- monto: solo números, sin $ ni puntos de miles. Decimales con punto (ej. 33320.08).
- concepto: el nombre del comercio o la persona, tal como aparece.
- categoría: elige UNA de esta lista.
  Gastos: ${CATEGORIAS_GASTO.join(", ")}.
  Ingresos: ${CATEGORIAS_INGRESO.join(", ")}.
- subcategoría: corta (ej. Supermercado, DiDi, Gimnasio). Si no sabes, déjala vacía.
- comentario: EMPIEZA con la cuenta de donde salió o a donde entró la plata: ${cuentas.join(", ")}. Luego cualquier duda.
  Si la plata pasó entre mis cuentas, escribe origen → destino (ej. "Nequi → Nu" al pagar la tarjeta Nu desde Nequi).
  Si una compra es a cuotas, dilo aquí (ej. "Nu a 3 meses").
  Si el movimiento es en dólares (ej. ARQ): el monto va EN PESOS al cambio del pantallazo y en el comentario pones los dólares (ej. "ARQ → Nequi US$100").
- No inventes movimientos. Si un dato no se lee bien, ponlo igual y escribe "REVISAR" en el comentario.
- No repitas un movimiento que aparezca en dos pantallazos.

Responde SOLO con este bloque, para que yo lo copie:

MOVIMIENTOS
2026-11-05 | gasto | 17540 | Tienda D1 Sabaneta | Alimentación | Supermercado | Nu
2026-11-20 | ingreso | 696670 | SAS (Nómina) | Trabajo | Nómina | Nequi
2026-11-21 | transferencia | 350000 | Pago tarjeta Nu | Otros | Pago tarjeta | Nequi → Nu
FIN`;
}

const TIPOS: Record<string, MovImportado["tipo"]> = {
  gasto: "gasto", egreso: "gasto", compra: "gasto", pago: "gasto",
  ingreso: "ingreso", entrada: "ingreso",
  transferencia: "transferencia", envio: "transferencia", "envío": "transferencia",
  reverso: "reverso", devolucion: "reverso", "devolución": "reverso", reembolso: "reverso",
};

/** Convierte "33.320,08", "$ 17.540", "1,342,000" o "33320.08" en número. */
export function leerMonto(texto: string): number {
  const s = texto.replace(/[^\d.,]/g, "");
  // El último separador seguido de 1–2 dígitos es el decimal ("$70,000.00", "33.320,08");
  // cualquier otro es separador de miles ("17.540", "1,342,000").
  const i = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
  const dec = i >= 0 ? s.length - i - 1 : 0;
  if (dec === 1 || dec === 2) return Number(s.slice(0, i).replace(/[.,]/g, "") + "." + s.slice(i + 1));
  return Number(s.replace(/[.,]/g, ""));
}

function leerFecha(texto: string): string | null {
  const t = texto.trim();
  const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const lat = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  const partes = iso ? [iso[1], iso[2], iso[3]] : lat ? [lat[3], lat[2], lat[1]] : null;
  if (!partes) return null;
  const [a, m, d] = partes;
  const f = `${a}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const real = new Date(`${f}T12:00:00Z`);
  // Rechaza fechas imposibles (mes 13, 31 de febrero…).
  return !isNaN(real.getTime()) && real.toISOString().slice(0, 10) === f ? f : null;
}

/** Lee el bloque MOVIMIENTOS … FIN (o líneas sueltas con " | "). */
export function leerMovimientos(texto: string): ResultadoLectura {
  const movimientos: MovImportado[] = [];
  const errores: ResultadoLectura["errores"] = [];
  const lineas = texto.split(/\r?\n/);
  lineas.forEach((cruda, i) => {
    const linea = cruda.trim().replace(/^[-*•]\s*/, "").replace(/^\|/, "").replace(/\|$/, "");
    // Ignora saludos de la IA, encabezados y separadores: solo cuentan líneas con columnas.
    if (!/[|	]/.test(linea) || /^fecha\s*\|/i.test(linea) || /^[-|\s:]+$/.test(linea)) return;
    const partes = linea.split(/\s*\|\s*|\t/).map((p) => p.trim());
    if (partes.length < 4) {
      errores.push({ linea: i + 1, texto: cruda, motivo: "Le faltan columnas" });
      return;
    }
    const [f, t, mo, concepto, categoria = "", sub = "", ...resto] = partes;
    const fecha = leerFecha(f);
    const tipo = TIPOS[t.toLowerCase()];
    const monto = leerMonto(mo);
    if (!fecha) return void errores.push({ linea: i + 1, texto: cruda, motivo: "Fecha no válida" });
    if (!tipo) return void errores.push({ linea: i + 1, texto: cruda, motivo: `Tipo «${t}» no reconocido` });
    if (!(monto > 0)) return void errores.push({ linea: i + 1, texto: cruda, motivo: "Monto no válido" });
    if (!concepto) return void errores.push({ linea: i + 1, texto: cruda, motivo: "Falta el concepto" });
    movimientos.push({
      fecha, tipo, monto: Math.round(monto * 100) / 100, concepto: concepto.slice(0, 200),
      categoria: categoria || "Otros", subcategoria: sub || null, comentario: resto.join(" | ") || null,
    });
  });
  return { movimientos, errores };
}

/** Llave para detectar repetidos (mismo día, tipo, monto y concepto). */
export const llaveMov = (m: { fecha: string; tipo: string; monto: number; concepto: string }) =>
  `${m.fecha}|${m.tipo}|${Number(m.monto).toFixed(2)}|${m.concepto.trim().toLowerCase()}`;
