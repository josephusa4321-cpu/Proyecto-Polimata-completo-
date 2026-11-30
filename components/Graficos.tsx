import Link from "next/link";

/** Colores para categorías: los primeros son los más fuertes. */
export const PALETA = ["#f2582a", "#15171c", "#3b7ddd", "#17a05d", "#9b6bdf", "#e8a317", "#e5484d", "#14b8a6", "#8a8f99", "#c2c6cd"];

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const compacto = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(".", ",")} M` : n >= 1000 ? `${Math.round(n / 1000)} mil` : String(Math.round(n));

/** Barras dobles por mes: ingresos (negro) y gastos (naranja rayado). */
export function GraficoMeses({ serie, elegido, ruta }: { serie: { mes: string; ingresos: number; gastos: number }[]; elegido: string; ruta: string }) {
  const max = Math.max(1, ...serie.flatMap((s) => [s.ingresos, s.gastos]));
  const marcas = [1, 0.75, 0.5, 0.25, 0];
  return (
    <div className="flex gap-3">
      <div className="flex h-52 flex-col justify-between pb-6 text-right text-[10px] text-tenue">
        {marcas.map((m) => <span key={m}>{compacto(max * m)}</span>)}
      </div>
      <div className="relative flex h-52 flex-1 items-end justify-between gap-1.5 border-b border-linea pb-0">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 bottom-0 flex flex-col justify-between">
          {marcas.slice(0, -1).map((m) => <span key={m} className="border-t border-dashed border-linea" />)}
          <span />
        </div>
        {serie.map((s) => {
          const sel = s.mes === elegido;
          return (
            <Link key={s.mes} href={`${ruta}?mes=${s.mes}`} title={`${s.mes}: entró ${compacto(s.ingresos)}, salió ${compacto(s.gastos)}`}
              className={`group relative flex h-full flex-1 flex-col items-center justify-end rounded-xl pt-2 transition ${sel ? "bg-panel-2" : "hover:bg-panel-2/60"}`}>
              <div className="flex h-full w-full items-end justify-center gap-1 px-1">
                <span className="w-1/2 max-w-4 rounded-t-md bg-texto transition-[height] duration-700" style={{ height: `${(s.ingresos / max) * 100}%` }} />
                <span className="rayado w-1/2 max-w-4 rounded-t-md bg-oro transition-[height] duration-700" style={{ height: `${(s.gastos / max) * 100}%` }} />
              </div>
              <span className={`absolute -bottom-6 text-[11px] ${sel ? "font-semibold text-texto" : "text-tenue"}`}>{MESES[Number(s.mes.slice(5)) - 1]}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/** Dona de categorías con el total en el centro. */
export function Dona({ partes, centro, subtitulo, tam = 200 }: { partes: { nombre: string; valor: number }[]; centro: string; subtitulo: string; tam?: number }) {
  const total = partes.reduce((s, p) => s + p.valor, 0);
  const grosor = 26;
  const r = (tam - grosor) / 2;
  const c = 2 * Math.PI * r;
  let acumulado = 0;
  return (
    <div className="relative shrink-0" style={{ width: tam, height: tam }}>
      <svg width={tam} height={tam} className="-rotate-90">
        <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke="var(--color-panel-2)" strokeWidth={grosor} />
        {total > 0 && partes.map((p, i) => {
          const largo = (p.valor / total) * c;
          const seg = (
            <circle key={p.nombre} cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke={PALETA[i % PALETA.length]} strokeWidth={grosor}
              strokeDasharray={`${Math.max(0, largo - 2)} ${c}`} strokeDashoffset={-acumulado} />
          );
          acumulado += largo;
          return seg;
        })}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <span className="cifra text-xl text-texto">{centro}</span>
        <span className="text-[11px] text-tenue">{subtitulo}</span>
      </div>
    </div>
  );
}

/** Mini barras del gasto por día del mes. */
export function BarrasDia({ dias, hoyDia }: { dias: { dia: number; valor: number }[]; hoyDia: number | null }) {
  const max = Math.max(1, ...dias.map((d) => d.valor));
  return (
    <div>
      <div className="flex h-24 items-end gap-[3px]">
        {dias.map((d) => (
          <span key={d.dia} title={`Día ${d.dia}: ${compacto(d.valor)}`}
            className={`flex-1 rounded-t-sm ${d.valor === 0 ? "bg-panel-3" : d.valor === max ? "bg-oro" : "bg-texto/80"} ${hoyDia === d.dia ? "ring-2 ring-oro/40" : ""}`}
            style={{ height: `${d.valor === 0 ? 4 : Math.max(6, (d.valor / max) * 100)}%` }} />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-tenue"><span>1</span><span>{Math.ceil(dias.length / 2)}</span><span>{dias.length}</span></div>
    </div>
  );
}

/** Etiqueta de cambio vs mes anterior. `buenoSiSube` define el color. */
export function Cambio({ valor, buenoSiSube }: { valor: number | null; buenoSiSube: boolean }) {
  if (valor === null) return <span className="text-[11px] text-tenue">sin mes anterior</span>;
  const bueno = valor === 0 ? true : (valor > 0) === buenoSiSube;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${bueno ? "bg-menta/10 text-menta" : "bg-coral/10 text-coral"}`}>
      {valor > 0 ? "↑" : valor < 0 ? "↓" : "="} {Math.abs(valor)}%
    </span>
  );
}
