import { hoy, mesVecino, rangoMes } from "./fechas";

export type MovAnalisis = { tipo: string; monto: number; fecha: string; categoria: string; concepto: string };

export type Totales = { ingresos: number; gastos: number; balance: number; ahorro: number | null; gastoDiario: number; movimientos: number };

/** Cambio porcentual frente al valor anterior (null si no hay base). */
export const cambio = (actual: number, previo: number) => (previo > 0 ? Math.round(((actual - previo) / previo) * 100) : null);

function totales(movs: MovAnalisis[], mes: string): Totales {
  const delMes = movs.filter((m) => m.fecha.startsWith(mes));
  const suma = (t: string) => delMes.filter((m) => m.tipo === t).reduce((s, m) => s + m.monto, 0);
  const ingresos = suma("ingreso");
  const gastos = suma("gasto") - suma("reverso");
  const actual = hoy().slice(0, 7);
  const { dias } = rangoMes(mes);
  const transcurridos = mes === actual ? Number(hoy().slice(8)) : mes < actual ? dias : 1;
  return {
    ingresos, gastos, balance: ingresos - gastos,
    ahorro: ingresos > 0 ? Math.round(((ingresos - gastos) / ingresos) * 100) : null,
    gastoDiario: Math.round(gastos / Math.max(1, transcurridos)),
    movimientos: delMes.length,
  };
}

function agrupar(movs: MovAnalisis[], clave: (m: MovAnalisis) => string) {
  const mapa = new Map<string, { nombre: string; valor: number; veces: number }>();
  for (const m of movs) {
    const k = clave(m);
    const previo = mapa.get(k.toLowerCase()) ?? { nombre: k, valor: 0, veces: 0 };
    previo.valor += m.monto;
    previo.veces += 1;
    mapa.set(k.toLowerCase(), previo);
  }
  return [...mapa.values()].sort((a, b) => b.valor - a.valor);
}

/** Nombre corto para agrupar comercios: "COMPRA EN TIENDA D1 MED EL" → "Tienda D1". */
function comercio(concepto: string) {
  const c = concepto.replace(/^(compra en|pago en|para)\s+/i, "").trim();
  if (/\bd1\b/i.test(c)) return "Tienda D1";
  if (/didi/i.test(c)) return "DiDi";
  if (/uber/i.test(c)) return "Uber";
  if (/smart ?fit/i.test(c)) return "Smart Fit";
  if (/hetzner/i.test(c)) return "Hetzner";
  if (/anthropic|claude/i.test(c)) return "Claude (Anthropic)";
  if (/domino/i.test(c)) return "Domino's Pizza";
  if (/carulla/i.test(c)) return "Carulla";
  if (/c[ií]vica/i.test(c)) return "Recarga Cívica";
  if (/iglesia|diezmo/i.test(c)) return "Iglesia / diezmo";
  if (/mercado ?libre|merpago/i.test(c)) return "Mercado Libre";
  if (/tigo/i.test(c)) return "Tigo";
  return c.length > 28 ? c.slice(0, 26) + "…" : c;
}

export function analizar(movs: MovAnalisis[], mes: string) {
  const previo = mesVecino(mes, -1);
  const gastosDe = (m: string) => movs.filter((x) => x.tipo === "gasto" && x.fecha.startsWith(m));

  const actual = totales(movs, mes);
  const anterior = totales(movs, previo);

  const catPrevias = new Map(agrupar(gastosDe(previo), (m) => m.categoria).map((c) => [c.nombre.toLowerCase(), c.valor]));
  const totalGasto = gastosDe(mes).reduce((s, m) => s + m.monto, 0);
  const categorias = agrupar(gastosDe(mes), (m) => m.categoria).map((c) => {
    const antes = catPrevias.get(c.nombre.toLowerCase()) ?? 0;
    return { ...c, pct: totalGasto ? Math.round((c.valor / totalGasto) * 1000) / 10 : 0, antes, cambio: cambio(c.valor, antes) };
  });

  const comercios = agrupar(gastosDe(mes), (m) => comercio(m.concepto)).slice(0, 6);
  const mayor = [...gastosDe(mes)].sort((a, b) => b.monto - a.monto)[0] ?? null;

  // Serie de los últimos 8 meses hasta el elegido.
  const serie = Array.from({ length: 8 }, (_, i) => mesVecino(mes, i - 7)).map((m) => {
    const t = totales(movs, m);
    const top = agrupar(gastosDe(m), (x) => x.categoria)[0];
    return { mes: m, ingresos: t.ingresos, gastos: t.gastos, ahorro: t.ahorro, movimientos: t.movimientos, topCategoria: top ? top.nombre : null };
  });

  const { dias } = rangoMes(mes);
  const porDia = Array.from({ length: dias }, (_, i) => {
    const f = `${mes}-${String(i + 1).padStart(2, "0")}`;
    const items = gastosDe(mes).filter((m) => m.fecha === f).sort((a, b) => b.monto - a.monto);
    return {
      dia: i + 1, fecha: f, valor: items.reduce((s, m) => s + m.monto, 0),
      items: items.map((m) => ({ concepto: m.concepto, monto: m.monto, categoria: m.categoria })),
    };
  });

  return { actual, anterior, categorias, comercios, mayor, serie, porDia };
}
