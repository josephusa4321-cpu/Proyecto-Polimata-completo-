import { hoy, rangoMes } from "./fechas";

export type MovInforme = { tipo: string; monto: number; fecha: string; categoria: string };

export type InformeMes = {
  mes: string;
  ingresos: number;
  gastos: number; // gastos netos de reversos
  transferencias: number;
  balance: number;
  ahorro: number | null; // % del ingreso
  gastoDiario: number;
  categorias: { nombre: string; valor: number }[];
  presupuesto: number | null;
  presupuestoUsado: number | null;
  semaforo: { color: "verde" | "amarillo" | "rojo" | "gris"; texto: string };
};

/** Agrupa los movimientos por mes (aaaa-mm), del más reciente al más antiguo. */
export function informesPorMes(movs: MovInforme[], presupuestos: Record<string, number>): InformeMes[] {
  const meses = new Map<string, MovInforme[]>();
  for (const m of movs) {
    const k = m.fecha.slice(0, 7);
    meses.set(k, [...(meses.get(k) ?? []), m]);
  }
  const actual = hoy().slice(0, 7);
  if (!meses.has(actual)) meses.set(actual, []);

  return [...meses.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([mes, lista]) => {
      const suma = (tipo: string) => lista.filter((m) => m.tipo === tipo).reduce((s, m) => s + m.monto, 0);
      const ingresos = suma("ingreso");
      const gastos = suma("gasto") - suma("reverso");
      const transferencias = suma("transferencia");
      const balance = ingresos - gastos;
      const cat = new Map<string, number>();
      for (const m of lista.filter((x) => x.tipo === "gasto")) cat.set(m.categoria, (cat.get(m.categoria) ?? 0) + m.monto);
      const { dias } = rangoMes(mes);
      const diasCorridos = mes === actual ? Number(hoy().slice(8)) : dias;
      const presupuesto = presupuestos[mes] ?? null;
      const ahorro = ingresos > 0 ? Math.round((balance / ingresos) * 100) : null;
      const semaforo: InformeMes["semaforo"] =
        ingresos === 0 && gastos === 0
          ? { color: "gris", texto: "Sin datos" }
          : balance < 0
            ? { color: "rojo", texto: "Gastaste más de lo que entró" }
            : (ahorro ?? 0) < 10
              ? { color: "amarillo", texto: "Ahorro bajo (menos del 10 %)" }
              : { color: "verde", texto: "Mes sano" };
      return {
        mes,
        ingresos,
        gastos,
        transferencias,
        balance,
        ahorro,
        gastoDiario: Math.round(gastos / Math.max(diasCorridos, 1)),
        categorias: [...cat].map(([nombre, valor]) => ({ nombre, valor })).sort((a, b) => b.valor - a.valor),
        presupuesto,
        presupuestoUsado: presupuesto ? Math.round((gastos / presupuesto) * 100) : null,
        semaforo,
      };
    });
}
