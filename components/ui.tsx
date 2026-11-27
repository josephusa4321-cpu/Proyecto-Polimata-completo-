import Link from "next/link";
import { mesVecino, nombreMes } from "@/lib/fechas";

export function Kpi({ titulo, valor, detalle, tono }: { titulo: string; valor: string; detalle?: string; tono?: "bien" | "mal" }) {
  const color = tono === "mal" ? "text-red-600" : tono === "bien" ? "text-marca" : "text-zinc-900";
  return (
    <div className="tarjeta">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{titulo}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${color}`}>{valor}</p>
      {detalle && <p className="mt-0.5 text-xs text-zinc-500">{detalle}</p>}
    </div>
  );
}

export function Titulo({ children, accion }: { children: React.ReactNode; accion?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h1 className="text-2xl font-bold tracking-tight">{children}</h1>
      {accion}
    </div>
  );
}

export function SelectorMes({ mes, ruta }: { mes: string; ruta: string }) {
  return (
    <div className="flex items-center gap-1 text-sm">
      <Link href={`${ruta}?mes=${mesVecino(mes, -1)}`} className="rounded-lg px-2 py-1 hover:bg-zinc-200" aria-label="Mes anterior">←</Link>
      <span className="min-w-32 text-center font-medium">{nombreMes(mes)}</span>
      <Link href={`${ruta}?mes=${mesVecino(mes, 1)}`} className="rounded-lg px-2 py-1 hover:bg-zinc-200" aria-label="Mes siguiente">→</Link>
    </div>
  );
}

/** Barra horizontal simple para rankings (categoría, materia...). */
export function Barras({ filas, formato }: { filas: { nombre: string; valor: number }[]; formato: (n: number) => string }) {
  if (filas.length === 0) return <p className="text-sm text-zinc-500">Todavía no hay datos este mes.</p>;
  const max = Math.max(...filas.map((f) => f.valor));
  return (
    <ul className="space-y-2">
      {filas.map((f) => (
        <li key={f.nombre} className="text-sm">
          <div className="flex justify-between gap-2"><span>{f.nombre}</span><span className="tabular-nums text-zinc-600">{formato(f.valor)}</span></div>
          <div className="mt-1 h-2 rounded-full bg-zinc-100"><div className="h-2 rounded-full bg-marca" style={{ width: `${(f.valor / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export function agrupar<T>(items: T[], clave: (t: T) => string, valor: (t: T) => number) {
  const m = new Map<string, number>();
  for (const it of items) m.set(clave(it), (m.get(clave(it)) ?? 0) + valor(it));
  return [...m].map(([nombre, valor]) => ({ nombre, valor })).sort((a, b) => b.valor - a.valor);
}
