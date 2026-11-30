import Link from "next/link";
import { mesVecino, nombreMes } from "@/lib/fechas";

type Tono = "bien" | "mal" | "oro";
const COLOR_TONO: Record<Tono, string> = { bien: "text-menta", mal: "text-coral", oro: "text-oro" };

export function Kpi({ titulo, valor, detalle, tono }: { titulo: string; valor: string; detalle?: string; tono?: Tono }) {
  return (
    <div className="rounded-2xl border border-linea bg-panel/70 px-3.5 py-3">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-tenue">{titulo}</p>
      <p className={`cifra mt-1.5 truncate text-lg font-semibold sm:text-xl ${tono ? COLOR_TONO[tono] : "text-texto"}`}>{valor}</p>
      {detalle && <p className="mt-0.5 truncate text-[11px] text-tenue">{detalle}</p>}
    </div>
  );
}

export function Titulo({ children, accion, kicker }: { children: React.ReactNode; accion?: React.ReactNode; kicker?: string }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        {kicker && <p className="kicker mb-1">{kicker}</p>}
        <h1 className="display text-4xl leading-none text-texto">{children}</h1>
      </div>
      {accion}
    </div>
  );
}

export function SelectorMes({ mes, ruta }: { mes: string; ruta: string }) {
  return (
    <div className="flex items-center gap-1 rounded-full border border-linea bg-panel/70 p-1 text-sm">
      <Link href={`${ruta}?mes=${mesVecino(mes, -1)}`} className="grid size-8 place-items-center rounded-full text-suave hover:bg-panel-3 hover:text-texto" aria-label="Mes anterior">‹</Link>
      <span className="min-w-28 text-center font-medium capitalize">{nombreMes(mes)}</span>
      <Link href={`${ruta}?mes=${mesVecino(mes, 1)}`} className="grid size-8 place-items-center rounded-full text-suave hover:bg-panel-3 hover:text-texto" aria-label="Mes siguiente">›</Link>
    </div>
  );
}

/** Barras horizontales para rankings (categorías, materias…). */
export function Barras({ filas, formato, color = "oro" }: { filas: { nombre: string; valor: number }[]; formato: (n: number) => string; color?: "oro" | "coral" | "menta" }) {
  if (filas.length === 0) return <p className="text-sm text-tenue">Todavía no hay datos este mes.</p>;
  const max = Math.max(...filas.map((f) => f.valor));
  const total = filas.reduce((s, f) => s + f.valor, 0);
  const grad = { oro: "from-oro/70 to-oro", coral: "from-coral/60 to-coral", menta: "from-menta/60 to-menta" }[color];
  return (
    <ul className="space-y-3">
      {filas.map((f) => (
        <li key={f.nombre} className="text-sm">
          <div className="flex items-baseline justify-between gap-2">
            <span className="truncate text-texto">{f.nombre}</span>
            <span className="shrink-0">
              <span className="cifra text-texto">{formato(f.valor)}</span>
              <span className="cifra ml-2 text-xs text-tenue">{Math.round((f.valor / total) * 100)}%</span>
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-panel-3">
            <div className={`h-full rounded-full bg-gradient-to-r ${grad}`} style={{ width: `${Math.max(2, (f.valor / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Anillo de progreso (0–100). */
export function Anillo({ pct, tam = 64, grosor = 6, children }: { pct: number; tam?: number; grosor?: number; children?: React.ReactNode }) {
  const r = (tam - grosor) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative grid place-items-center" style={{ width: tam, height: tam }}>
      <svg width={tam} height={tam} className="-rotate-90">
        <circle cx={tam / 2} cy={tam / 2} r={r} stroke="var(--color-panel-3)" strokeWidth={grosor} fill="none" />
        <circle cx={tam / 2} cy={tam / 2} r={r} stroke="var(--color-oro)" strokeWidth={grosor} fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, Math.max(0, pct)) / 100)} className="transition-[stroke-dashoffset] duration-700" />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

export function Vacio({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-linea-2 px-4 py-6 text-center text-sm text-tenue">{children}</p>;
}

export function agrupar<T>(items: T[], clave: (t: T) => string, valor: (t: T) => number) {
  const m = new Map<string, number>();
  for (const it of items) m.set(clave(it), (m.get(clave(it)) ?? 0) + valor(it));
  return [...m].map(([nombre, valor]) => ({ nombre, valor })).sort((a, b) => b.valor - a.valor);
}
