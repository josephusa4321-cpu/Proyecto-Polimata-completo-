/** Una cuenta con su saldo de hoy (vista `saldos_cuentas`). */
export type Cuenta = {
  id: string;
  nombre: string;
  tipo: "banco" | "tarjeta" | "plataforma" | "efectivo";
  moneda: "COP" | "USD";
  orden: number;
  saldo: number;
  corte: string;
  movimientos: number;
};

/** Lo mínimo que necesita el formulario para elegir cuenta. */
export type CuentaCorta = Pick<Cuenta, "id" | "nombre" | "moneda" | "tipo">;

export type Trm = { valor: number; fecha: string; fuente: string };

export const ICONO_CUENTA: Record<Cuenta["tipo"], string> = { banco: "🏦", tarjeta: "💳", plataforma: "🌐", efectivo: "💵" };

export const aCuenta = (c: Record<string, unknown>): Cuenta => ({
  id: String(c.id),
  nombre: String(c.nombre),
  tipo: c.tipo as Cuenta["tipo"],
  moneda: c.moneda === "USD" ? "USD" : "COP",
  orden: Number(c.orden ?? 0),
  saldo: Number(c.saldo ?? 0),
  corte: String(c.corte ?? ""),
  movimientos: Number(c.movimientos ?? 0),
});

/** Valor en pesos de un saldo (los dólares a la TRM). */
export const enPesos = (c: Pick<Cuenta, "saldo" | "moneda">, trm: number | null) =>
  c.moneda === "USD" ? (trm ? c.saldo * trm : 0) : c.saldo;

/**
 * TRM de hoy (pesos por dólar). Primero la oficial de la Superfinanciera (datos.gov.co);
 * si falla, una tasa de mercado. Se guarda una hora para no consultarla en cada visita.
 */
export async function trmHoy(): Promise<Trm | null> {
  try {
    const r = await fetch(
      "https://www.datos.gov.co/resource/32sa-8pi3.json?$select=valor,vigenciadesde&$order=vigenciadesde%20DESC&$limit=1",
      { next: { revalidate: 3600 }, signal: AbortSignal.timeout(4000) },
    );
    const [fila] = (await r.json()) as { valor: string; vigenciadesde: string }[];
    const valor = Number(fila?.valor);
    if (valor > 1000) return { valor, fecha: fila.vigenciadesde.slice(0, 10), fuente: "TRM oficial" };
  } catch {}
  try {
    const r = await fetch("https://open.er-api.com/v6/latest/USD", { next: { revalidate: 3600 }, signal: AbortSignal.timeout(4000) });
    const d = (await r.json()) as { rates?: { COP?: number }; time_last_update_utc?: string };
    const valor = Number(d.rates?.COP);
    if (valor > 1000) return { valor, fecha: new Date(d.time_last_update_utc ?? Date.now()).toISOString().slice(0, 10), fuente: "tasa de mercado" };
  } catch {}
  return null;
}
