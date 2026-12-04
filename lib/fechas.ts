const ZONA = "America/Bogota";

/** Fecha de hoy (aaaa-mm-dd) en la zona horaria de Colombia. */
export function hoy(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date());
}

/** Día (aaaa-mm-dd, hora de Colombia) de una marca de tiempo ISO. */
export function diaDe(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date(iso));
}

/** Suma (o resta) días a una fecha aaaa-mm-dd. */
export function sumarDias(f: string, dias: number): string {
  const [a, m, d] = f.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

/** Días de `desde` a `hasta` (negativo si `hasta` ya pasó). */
export function diasEntre(desde: string, hasta: string): number {
  const ms = (f: string) => {
    const [a, m, d] = f.split("-").map(Number);
    return Date.UTC(a, m - 1, d);
  };
  return Math.round((ms(hasta) - ms(desde)) / 86400000);
}

/** «hoy», «mañana», «en 3 días», «ayer», «hace 5 días». */
export function cuando(f: string, desde = hoy()): string {
  const d = diasEntre(desde, f);
  if (d === 0) return "hoy";
  if (d === 1) return "mañana";
  if (d === -1) return "ayer";
  return d > 0 ? `en ${d} días` : `hace ${-d} días`;
}

/** Mes válido (aaaa-mm) a partir de un parámetro de URL, o el mes actual. */
export function mesValido(param?: string | string[]): string {
  const v = Array.isArray(param) ? param[0] : param;
  return v && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : hoy().slice(0, 7);
}

/** Primer día del mes y primer día del mes siguiente (para filtros gte/lt). */
export function rangoMes(mes: string): { desde: string; hasta: string; dias: number } {
  const [a, m] = mes.split("-").map(Number);
  const sig = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
  const dias = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return { desde: `${mes}-01`, hasta: `${sig}-01`, dias };
}

export function mesVecino(mes: string, delta: number): string {
  const [a, m] = mes.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function nombreMes(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  const s = new Intl.DateTimeFormat("es-CO", { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(Date.UTC(a, m - 1, 1)),
  );
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function fechaCorta(f: string): string {
  const [a, m, d] = f.split("-").map(Number);
  return new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", weekday: "short", timeZone: "UTC" }).format(
    new Date(Date.UTC(a, m - 1, d)),
  );
}

/** Inicial del día de la semana (Do, Lu, Ma...) para la cuadrícula de hábitos. */
export function diaSemana(mes: string, dia: number): string {
  const [a, m] = mes.split("-").map(Number);
  return ["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sá"][new Date(Date.UTC(a, m - 1, dia)).getUTCDay()];
}

const cop = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
export const pesos = (n: number) => cop.format(n);

export const horas = (min: number) => (min / 60).toFixed(1).replace(".", ",") + " h";
