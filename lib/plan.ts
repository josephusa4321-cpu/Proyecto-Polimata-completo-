/**
 * Plan de estudio fijo: tú eliges una vez la fila de árboles y la app decide cada día qué toca.
 * Sin importaciones, para poder probarlo con `node` directamente.
 */

/** Árboles que rotan a la vez. Los demás de la fila esperan. */
export const MAX_ACTIVOS = 3;
/** Temas abiertos (empezados y todavía sin un repaso bueno) antes de frenar los nuevos. */
export const MAX_ABIERTOS = 3;
/** Repasos que se muestran por día. El resto espera sin asustar. */
export const REPASOS_DIA = 5;
/** Con más repasos vencidos que esto, el día es solo de repaso. */
export const ATRASO_SOLO_REPASO = 10;

export type ArbolPlan = { id: string; titulo: string; icono: string | null; orden: number; pendientes: number };

/** Los árboles activos: los primeros de la fila a los que todavía les quedan temas. */
export function activos<T extends { pendientes: number }>(fila: T[]): T[] {
  return fila.filter((a) => a.pendientes > 0).slice(0, MAX_ACTIVOS);
}

/**
 * El árbol de hoy: de los activos, el que lleva más tiempo sin estudiarse
 * (los que nunca, primero). Así rotan solos aunque te saltes días.
 */
export function arbolDeHoy<T extends { id: string }>(lista: T[], ultimo: Map<string, string>): T | null {
  let mejor: T | null = null;
  for (const a of lista) {
    if (!mejor) { mejor = a; continue; }
    const x = ultimo.get(a.id) ?? "", y = ultimo.get(mejor.id) ?? "";
    if (x < y) mejor = a;
  }
  return mejor;
}

/** Repasos que tocan hoy (con el tope del día) y los que quedan en espera. */
export function repasosDeHoy(vencidos: number, hechosHoy: number) {
  const hoy = Math.min(vencidos, Math.max(0, REPASOS_DIA - hechosHoy));
  return { hoy, enEspera: vencidos - hoy };
}

export type Freno = "estudiado" | "atraso" | "abiertos" | null;

/** ¿Por qué hoy no toca tema nuevo? (null: sí toca). */
export function freno(d: { estudiadoHoy: boolean; vencidos: number; abiertos: number }): Freno {
  if (d.estudiadoHoy) return "estudiado";
  if (d.vencidos > ATRASO_SOLO_REPASO) return "atraso";
  if (d.abiertos >= MAX_ABIERTOS) return "abiertos";
  return null;
}
