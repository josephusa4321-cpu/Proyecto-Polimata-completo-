/** Repaso espaciado: 1, 3, 7, 21 y 60 días. Si el puntaje fue bajo (< 5/6), se repasa al día siguiente. */
const INTERVALOS = [1, 3, 7, 21, 60];

export type DatosRepaso = {
  estado: string;
  fecha_hecha: string | null;
  ultimo_repaso: string | null;
  puntaje: number | null;
  repasos: number;
};

function sumarDias(fecha: string, dias: number): string {
  const [a, m, d] = fecha.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1, d + dias));
  return f.toISOString().slice(0, 10);
}

export function proximoRepaso(l: DatosRepaso): string | null {
  if (l.estado === "pendiente" || !l.fecha_hecha) return null;
  const base = l.ultimo_repaso ?? l.fecha_hecha;
  const dias = l.puntaje !== null && l.puntaje < 5 ? 1 : INTERVALOS[Math.min(l.repasos, INTERVALOS.length - 1)];
  return sumarDias(base, dias);
}

export function tocaRepaso(l: DatosRepaso, hoy: string): boolean {
  const p = proximoRepaso(l);
  return p !== null && p <= hoy;
}

/** Lee "Puntaje: 5/6" (o "5 de 6") del registro que entrega la IA. */
export function leerPuntaje(registro: string): number | null {
  const m = registro.match(/puntaje\s*:?\s*(\d)\s*(?:\/|de)\s*6/i);
  return m ? Number(m[1]) : null;
}
