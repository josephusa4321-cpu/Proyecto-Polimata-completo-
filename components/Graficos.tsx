"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { iconoCategoria } from "@/lib/categorias";

/** Colores para categorías: los primeros son los más fuertes. */
export const PALETA = ["#f2582a", "#15171c", "#3b7ddd", "#17a05d", "#9b6bdf", "#e8a317", "#e5484d", "#14b8a6", "#8a8f99", "#c2c6cd"];

const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const MESES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const cop = new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });
const pesos = (n: number) => cop.format(n);
const compacto = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(".", ",")} M` : n >= 1000 ? `${Math.round(n / 1000)} mil` : String(Math.round(n));
const nombreMes = (m: string) => `${MESES_LARGO[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const fechaLarga = (f: string) => {
  const d = new Date(`${f}T12:00:00Z`);
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES_LARGO[d.getUTCMonth()]}`;
};

/**
 * Hover en computador, toque en celular: el primer toque muestra el detalle y el segundo
 * (si hay acción) la ejecuta.
 */
function useActivo() {
  const [activo, setActivo] = useState<number | null>(null);
  const tipo = useRef<string>("mouse");
  return {
    activo,
    setActivo,
    props: (i: number, accion?: () => void) => ({
      onPointerEnter: (e: React.PointerEvent) => { tipo.current = e.pointerType; if (e.pointerType === "mouse") setActivo(i); },
      onPointerDown: (e: React.PointerEvent) => { tipo.current = e.pointerType; },
      onClick: () => {
        if (tipo.current !== "mouse" && activo !== i) return setActivo(i);
        accion?.();
      },
      onFocus: () => setActivo(i),
    }),
    salir: { onPointerLeave: (e: React.PointerEvent) => { if (e.pointerType === "mouse") setActivo(null); } },
  };
}

/** Caja flotante centrada sobre una columna (posición en % del ancho). */
function Burbuja({ x, children, dentro = false }: { x: number; children: React.ReactNode; dentro?: boolean }) {
  // Dentro de la gráfica va al lado de la columna; fuera, centrada encima.
  const desplazar = dentro ? (x < 50 ? "0%" : "-100%") : x < 18 ? "0%" : x > 82 ? "-100%" : "-50%";
  return (
    // El contenedor externo posiciona; el interno anima (si no, la animación pisa el translate).
    <div role="tooltip" className={`pointer-events-none absolute z-20 w-52 sm:w-56 ${dentro ? "top-0" : "bottom-full mb-2"}`}
      style={{ left: `${x}%`, transform: `translateX(${desplazar})` }}>
      <div className="rounded-2xl bg-texto p-3.5 text-white shadow-[0_16px_40px_-12px_rgb(17_19_24/0.5)]" style={{ animation: "subir .18s ease-out both" }}>
        {children}
      </div>
    </div>
  );
}

function Fila({ color, texto, valor, fuerte = false }: { color?: string; texto: string; valor: string; fuerte?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-3 text-xs ${fuerte ? "mt-1.5 border-t border-white/15 pt-1.5 font-semibold" : ""}`}>
      <span className="flex items-center gap-1.5 text-white/70">{color && <span className={`size-2 rounded-sm ${color}`} />}{texto}</span>
      <span className="cifra text-white">{valor}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Barras por mes: entró (negro) vs salió (naranja rayado)             */
/* ------------------------------------------------------------------ */
export type PuntoMes = { mes: string; ingresos: number; gastos: number; ahorro?: number | null; movimientos?: number; topCategoria?: string | null };

export function GraficoMeses({ serie, elegido, ruta, alto = 208 }: { serie: PuntoMes[]; elegido: string; ruta: string; alto?: number }) {
  const router = useRouter();
  const { activo, props, salir } = useActivo();
  const max = Math.max(1, ...serie.flatMap((s) => [s.ingresos, s.gastos]));
  const conGasto = serie.filter((s) => s.gastos > 0);
  const promedio = conGasto.length ? conGasto.reduce((s, x) => s + x.gastos, 0) / conGasto.length : 0;
  const marcas = [1, 0.75, 0.5, 0.25, 0];
  const p = activo !== null ? serie[activo] : null;

  return (
    <div className="flex gap-3" {...salir}>
      <div className="flex flex-col justify-between pb-6 text-right text-[10px] text-tenue" style={{ height: alto }}>
        {marcas.map((m) => <span key={m}>{compacto(max * m)}</span>)}
      </div>
      <div className="relative flex flex-1 items-end justify-between gap-1 border-b border-linea" style={{ height: alto - 24 }}>
        <div aria-hidden className="pointer-events-none absolute inset-0 flex flex-col justify-between">
          {marcas.slice(0, -1).map((m) => <span key={m} className="border-t border-dashed border-linea" />)}
          <span />
        </div>
        {promedio > 0 && (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 z-[1] border-t-2 border-dotted border-oro/50" style={{ bottom: `${(promedio / max) * 100}%` }}>
            <span className="absolute -top-4 left-0 rounded bg-panel px-1 text-[9px] font-semibold text-oro">promedio gasto</span>
          </div>
        )}
        {serie.map((s, i) => {
          const sel = s.mes === elegido;
          const atenuado = activo !== null && activo !== i;
          return (
            <button key={s.mes} type="button" {...props(i, () => router.push(`${ruta}?mes=${s.mes}`))}
              aria-label={`${nombreMes(s.mes)}: entró ${pesos(s.ingresos)}, salió ${pesos(s.gastos)}`}
              className={`relative flex h-full flex-1 flex-col items-center justify-end rounded-xl pt-2 outline-none transition ${sel ? "bg-panel-2" : ""} ${activo === i ? "bg-oro/[0.07]" : ""}`}>
              <div className={`flex h-full w-full items-end justify-center gap-[3px] px-0.5 transition-opacity ${atenuado ? "opacity-30" : ""}`}>
                <span className="crecer w-1/2 max-w-4 rounded-t-md bg-texto" style={{ height: `${(s.ingresos / max) * 100}%`, animationDelay: `${i * 45}ms` }} />
                <span className="crecer rayado w-1/2 max-w-4 rounded-t-md bg-oro" style={{ height: `${(s.gastos / max) * 100}%`, animationDelay: `${i * 45 + 25}ms` }} />
              </div>
              <span className={`absolute -bottom-6 text-[11px] ${sel || activo === i ? "font-semibold text-texto" : "text-tenue"}`}>{MESES[Number(s.mes.slice(5)) - 1]}</span>
            </button>
          );
        })}
        {p && activo !== null && (
          <Burbuja dentro x={activo < serie.length / 2 ? ((activo + 1) / serie.length) * 100 + 2 : (activo / serie.length) * 100 - 2}>
            <p className="mb-2 text-sm font-semibold">{nombreMes(p.mes)}</p>
            <Fila color="bg-white" texto="Entró" valor={pesos(p.ingresos)} />
            <Fila color="bg-oro" texto="Salió" valor={pesos(p.gastos)} />
            <Fila texto="Balance" valor={pesos(p.ingresos - p.gastos)} fuerte />
            {p.ahorro !== undefined && p.ahorro !== null && <Fila texto="Ahorraste" valor={`${p.ahorro}%`} />}
            {p.topCategoria && <p className="mt-2 text-[11px] text-white/60">Lo que más pesó: <span className="text-white">{p.topCategoria}</span></p>}
            {promedio > 0 && p.gastos > 0 && (
              <p className="mt-1 text-[11px] text-white/60">
                {p.gastos > promedio ? "▲" : "▼"} {Math.abs(Math.round(((p.gastos - promedio) / promedio) * 100))}% {p.gastos > promedio ? "más" : "menos"} que tu gasto promedio
              </p>
            )}
            <p className="mt-2 text-[10px] font-semibold uppercase tracking-wider text-oro-2">Toca para abrir el mes →</p>
          </Burbuja>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Dona + leyenda de categorías, conectadas                            */
/* ------------------------------------------------------------------ */
export type ParteCategoria = { nombre: string; valor: number; veces?: number; antes?: number; cambio?: number | null };

export function Categorias({ partes, tam = 200 }: { partes: ParteCategoria[]; tam?: number }) {
  const { activo, props, salir } = useActivo();
  const total = partes.reduce((s, p) => s + p.valor, 0);
  const grosor = 26;
  const r = (tam - grosor - 10) / 2;
  const c = 2 * Math.PI * r;
  const p = activo !== null ? partes[activo] : null;
  let acumulado = 0;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start" {...salir}>
      <div className="relative shrink-0" style={{ width: tam, height: tam }}>
        <svg width={tam} height={tam} className="-rotate-90">
          <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke="var(--color-panel-2)" strokeWidth={grosor} />
          {total > 0 && partes.map((parte, i) => {
            const largo = (parte.valor / total) * c;
            const seg = (
              <circle key={parte.nombre} cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke={PALETA[i % PALETA.length]}
                strokeWidth={activo === i ? grosor + 10 : grosor}
                strokeDasharray={`${Math.max(0, largo - 2)} ${c}`} strokeDashoffset={-acumulado}
                className="cursor-pointer transition-all duration-200"
                style={{ opacity: activo === null || activo === i ? 1 : 0.25 }}
                {...props(i)} />
            );
            acumulado += largo;
            return seg;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-content-center px-8 text-center">
          {p ? (
            <>
              <span className="line-clamp-2 text-[11px] font-medium leading-tight text-suave">{p.nombre}</span>
              <span className="cifra mt-0.5 text-lg text-texto">{pesos(p.valor)}</span>
              <span className="text-[11px] font-semibold" style={{ color: PALETA[activo! % PALETA.length] }}>{total ? Math.round((p.valor / total) * 100) : 0}% del gasto</span>
            </>
          ) : (
            <>
              <span className="cifra text-xl text-texto">{pesos(total)}</span>
              <span className="text-[11px] text-tenue">{partes.length} categorías</span>
            </>
          )}
        </div>
      </div>

      <ul className="w-full min-w-0 flex-1 space-y-1">
        {partes.map((parte, i) => {
          const on = activo === i;
          return (
            <li key={parte.nombre}>
              <button type="button" {...props(i)}
                className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left text-sm outline-none transition ${on ? "bg-panel-2" : ""} ${activo !== null && !on ? "opacity-45" : ""}`}>
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: PALETA[i % PALETA.length] }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-texto">{parte.nombre}</span>
                  {on && (
                    <span className="block text-[11px] text-tenue" style={{ animation: "subir .18s ease-out both" }}>
                      {parte.veces ? `${parte.veces} ${parte.veces === 1 ? "movimiento" : "movimientos"} · promedio ${pesos(parte.valor / parte.veces)}` : ""}
                      {parte.antes !== undefined ? ` · mes anterior ${pesos(parte.antes)}` : ""}
                    </span>
                  )}
                </span>
                <span className="cifra w-9 shrink-0 text-right text-xs text-tenue">{total ? Math.round((parte.valor / total) * 100) : 0}%</span>
                <span className="cifra shrink-0 whitespace-nowrap text-right text-texto">{pesos(parte.valor)}</span>
                <span className="hidden shrink-0 text-right sm:block">{parte.cambio !== undefined ? <Cambio valor={parte.cambio} buenoSiSube={false} /> : null}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Gasto día a día con el detalle de cada día                          */
/* ------------------------------------------------------------------ */
export type Dia = { dia: number; fecha: string; valor: number; items: { concepto: string; monto: number; categoria: string }[] };

export function BarrasDia({ dias, hoyDia }: { dias: Dia[]; hoyDia: number | null }) {
  const { activo, props, salir } = useActivo();
  const max = Math.max(1, ...dias.map((d) => d.valor));
  const conGasto = dias.filter((d) => d.valor > 0);
  const promedio = conGasto.length ? conGasto.reduce((s, d) => s + d.valor, 0) / conGasto.length : 0;
  const d = activo !== null ? dias[activo] : null;

  return (
    <div {...salir}>
      <div className="relative flex h-28 items-end gap-[3px]">
        {promedio > 0 && (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 z-[1] border-t border-dashed border-texto/25" style={{ bottom: `${(promedio / max) * 100}%` }} />
        )}
        {dias.map((x, i) => (
          <button key={x.dia} type="button" {...props(i)} aria-label={`Día ${x.dia}: ${pesos(x.valor)}`}
            className="group relative flex h-full flex-1 items-end outline-none">
            <span className={`crecer w-full rounded-t-sm transition ${
              activo === i ? "bg-oro" : x.valor === 0 ? "bg-panel-3" : x.valor === max ? "bg-oro" : "bg-texto/80"} ${
              activo !== null && activo !== i ? "opacity-35" : ""} ${hoyDia === x.dia ? "ring-2 ring-oro/40" : ""}`}
              style={{ height: `${x.valor === 0 ? 4 : Math.max(6, (x.valor / max) * 100)}%`, animationDelay: `${i * 12}ms` }} />
          </button>
        ))}
        {d && activo !== null && (
          <Burbuja x={((activo + 0.5) / dias.length) * 100}>
            <p className="text-sm font-semibold capitalize">{fechaLarga(d.fecha)}</p>
            {d.valor === 0 ? (
              <p className="mt-1 text-xs text-white/60">Día sin gastos 🎉</p>
            ) : (
              <>
                <p className="cifra mb-2 text-lg">{pesos(d.valor)}</p>
                {d.items.slice(0, 4).map((it, k) => <Fila key={k} texto={it.concepto.length > 22 ? it.concepto.slice(0, 21) + "…" : it.concepto} valor={pesos(it.monto)} />)}
                {d.items.length > 4 && <p className="mt-1 text-[11px] text-white/50">+{d.items.length - 4} más</p>}
                {promedio > 0 && (
                  <p className="mt-2 border-t border-white/15 pt-1.5 text-[11px] text-white/60">
                    {d.valor >= promedio ? `${(d.valor / promedio).toFixed(1).replace(".", ",")}× tu día promedio` : "Por debajo de tu día promedio"}
                  </p>
                )}
              </>
            )}
          </Burbuja>
        )}
      </div>
      <div className="mt-1.5 flex justify-between text-[10px] text-tenue">
        <span>1</span><span>{Math.ceil(dias.length / 2)}</span><span>{dias.length}</span>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Ranking de comercios con detalle al pasar                           */
/* ------------------------------------------------------------------ */
export function Ranking({ filas, total }: { filas: { nombre: string; valor: number; veces: number }[]; total: number }) {
  const { activo, props, salir } = useActivo();
  const max = filas[0]?.valor ?? 1;
  return (
    <ol className="space-y-1" {...salir}>
      {filas.map((c, i) => {
        const on = activo === i;
        return (
          <li key={c.nombre}>
            <button type="button" {...props(i)}
              className={`w-full rounded-xl px-2 py-2 text-left outline-none transition ${on ? "bg-panel-2" : ""} ${activo !== null && !on ? "opacity-50" : ""}`}>
              <div className="flex items-baseline gap-3 text-sm">
                <span className={`cifra grid size-6 shrink-0 place-items-center rounded-full text-[11px] ${i === 0 || on ? "bg-oro text-white" : "bg-panel-2 text-suave"}`}>{i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-medium text-texto">{c.nombre}</span>
                <span className="text-[11px] text-tenue">{c.veces} {c.veces === 1 ? "vez" : "veces"}</span>
                <span className="cifra w-24 text-right text-texto">{pesos(c.valor)}</span>
              </div>
              <div className="ml-9 mt-1.5 h-1.5 overflow-hidden rounded-full bg-panel-2">
                <div className={`crecer-x h-full rounded-full ${i === 0 || on ? "bg-oro" : "bg-texto/70"}`} style={{ width: `${(c.valor / max) * 100}%`, animationDelay: `${i * 60}ms` }} />
              </div>
              {on && (
                <p className="ml-9 mt-1.5 text-[11px] text-suave" style={{ animation: "subir .18s ease-out both" }}>
                  {total ? `${Math.round((c.valor / total) * 100)}% de todo lo que gastaste` : ""} · promedio {pesos(c.valor / c.veces)} por vez
                </p>
              )}
            </button>
          </li>
        );
      })}
    </ol>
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

/**
 * Categorías como anillos (pensado para el celular): cada círculo lleva su ícono
 * y un arco que muestra qué parte del gasto se llevó. Tocar uno muestra el detalle.
 */
export function CategoriasAnillos({ partes }: { partes: ParteCategoria[] }) {
  const [activo, setActivo] = useState<number | null>(null);
  const total = partes.reduce((s, p) => s + p.valor, 0);
  const tam = 60, grosor = 4, r = (tam - grosor) / 2, c = 2 * Math.PI * r;
  const p = activo !== null ? partes[activo] : null;
  return (
    <div>
      <ul className="grid grid-cols-4 gap-x-1 gap-y-3">
        {partes.map((parte, i) => {
          const pct = total ? parte.valor / total : 0;
          const on = activo === i;
          return (
            <li key={parte.nombre}>
              <button type="button" onClick={() => setActivo(on ? null : i)} aria-pressed={on}
                className={`flex w-full flex-col items-center gap-1 rounded-2xl py-1.5 transition active:scale-95 ${activo !== null && !on ? "opacity-45" : ""}`}>
                <span className="relative grid place-items-center" style={{ width: tam, height: tam }}>
                  <svg width={tam} height={tam} className="absolute inset-0 -rotate-90" aria-hidden>
                    <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke="var(--color-panel-3)" strokeWidth={grosor} />
                    <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke={PALETA[i % PALETA.length]} strokeWidth={grosor}
                      strokeLinecap="round" strokeDasharray={`${Math.max(0.01, pct * c)} ${c}`} />
                  </svg>
                  <span className={`grid size-11 place-items-center rounded-full text-xl ${on ? "bg-texto" : "bg-panel-2"}`} aria-hidden>{iconoCategoria(parte.nombre)}</span>
                </span>
                <span className="w-full truncate px-0.5 text-center text-[11px] text-suave">{parte.nombre}</span>
                <span className="cifra -mt-0.5 w-full truncate text-center text-xs text-texto">{pesos(parte.valor)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 rounded-2xl bg-panel-2 px-4 py-3 text-sm" aria-live="polite">
        {p ? (
          <>
            <p className="flex items-baseline justify-between gap-2">
              <span className="font-semibold text-texto">{p.nombre}</span>
              <span className="cifra text-texto">{pesos(p.valor)}</span>
            </p>
            <p className="mt-0.5 text-xs text-tenue">
              {total ? Math.round((p.valor / total) * 100) : 0}% del gasto
              {p.veces ? ` · ${p.veces} ${p.veces === 1 ? "movimiento" : "movimientos"}` : ""}
              {p.antes !== undefined ? ` · mes anterior ${pesos(p.antes)}` : ""}
            </p>
          </>
        ) : (
          <p className="flex items-baseline justify-between gap-2">
            <span className="text-suave">Total en {partes.length} categorías</span>
            <span className="cifra font-semibold text-texto">{pesos(total)}</span>
          </p>
        )}
      </div>
    </div>
  );
}
