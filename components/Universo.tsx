"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Lienzo } from "./Lienzo";
import { curvaEntre, disponerUniverso, enlaceRadial, limites, r1, type Caja, type Nodo } from "@/lib/universo";

export type NodoUniverso = Pick<Nodo, "id" | "padre_id" | "tipo" | "titulo" | "icono" | "color" | "orden" | "descripcion">;
export type Avance = { total: number; hechos: number; aprendiendo: number; saltados: number };
export type EnlaceArboles = { a: string; b: string; n: number };

const MEDIDA = { raiz: { w: 170, h: 170 }, rama: { w: 230, h: 92 }, area: { w: 200, h: 64 }, arbol: { w: 190, h: 104 } } as const;
/** Grosor de la línea que llega a cada tipo de nodo. */
const GROSOR = { raiz: 0, rama: 5, area: 3.5, arbol: 2.5 } as const;
const PAD = 90;

export function Universo({ nodos, avance, enlaces }: { nodos: NodoUniverso[]; avance: Record<string, Avance>; enlaces: EnlaceArboles[] }) {
  const [sobre, setSobre] = useState<string | null>(null);
  const raiz = nodos.find((n) => n.tipo === "raiz");
  const porId = useMemo(() => new Map(nodos.map((n) => [n.id, n])), [nodos]);
  const hijos = useMemo(() => {
    const m = new Map<string, string[]>();
    [...nodos].sort((a, b) => a.orden - b.orden).forEach((n) => n.padre_id && m.set(n.padre_id, [...(m.get(n.padre_id) ?? []), n.id]));
    return m;
  }, [nodos]);

  // Color de cada nodo: el de su área o, si no tiene, el de su rama.
  const colorDe = useMemo(() => {
    const m = new Map<string, string>();
    const pintar = (id: string, c: string) => {
      const n = porId.get(id);
      const propio = n?.tipo === "rama" || n?.tipo === "area" ? n.color ?? c : c;
      m.set(id, propio);
      (hijos.get(id) ?? []).forEach((h) => pintar(h, propio));
    };
    if (raiz) pintar(raiz.id, "#15171c");
    return m;
  }, [raiz, porId, hijos]);

  // Avance acumulado por rama / área / raíz.
  const sumado = useMemo(() => {
    const m = new Map<string, Avance>();
    const sumar = (id: string): Avance => {
      const propio = avance[id] ?? { total: 0, hechos: 0, aprendiendo: 0, saltados: 0 };
      const r = { ...propio };
      for (const h of hijos.get(id) ?? []) {
        const s = sumar(h);
        r.total += s.total; r.hechos += s.hechos; r.aprendiendo += s.aprendiendo; r.saltados += s.saltados;
      }
      m.set(id, r);
      return r;
    };
    if (raiz) sumar(raiz.id);
    return m;
  }, [raiz, hijos, avance]);

  // Raíz al centro, ramas y áreas en anillos y todos los árboles en la órbita de afuera.
  const { cajas, orbitas } = useMemo(() => {
    if (!raiz) return { cajas: new Map<string, Caja>(), orbitas: [] as number[] };
    return disponerUniverso(raiz.id, (id) => hijos.get(id) ?? [], (id) => MEDIDA[porId.get(id)?.tipo as keyof typeof MEDIDA] ?? MEDIDA.arbol,
      (id) => porId.get(id)?.tipo === "arbol");
  }, [raiz, hijos, porId]);

  // Árboles que comparten temas: cada curva esquiva las cajas que tiene en medio.
  const curvas = useMemo(() => {
    const todas = [...cajas.values()];
    return enlaces.flatMap((e) => {
      const a = cajas.get(e.a), b = cajas.get(e.b);
      return a && b ? [{ ...e, d: curvaEntre(a, b, todas) }] : [];
    });
  }, [cajas, enlaces]);

  if (!raiz) return null;
  const lim = limites(cajas.values());
  // Las cajas y las líneas se calculan con la raíz en (0, 0); en el lienzo se corren hasta aquí.
  const dx = r1(PAD - lim.x0), dy = r1(PAD - lim.y0);
  const pct = (a?: Avance) => (a && a.total - a.saltados > 0 ? Math.round((a.hechos / (a.total - a.saltados)) * 100) : 0);
  const maxEnlace = Math.max(1, ...enlaces.map((e) => e.n));

  return (
    <div className="space-y-4">
      <Lienzo contenido={{ w: lim.w + PAD * 2, h: lim.h + PAD * 2 }} clave="universo" alto="min(80vh, 860px, 120vw)" legible={0}>
        <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={lim.w + PAD * 2} height={lim.h + PAD * 2} aria-hidden>
          <g transform={`translate(${dx} ${dy})`}>
            {/* órbitas */}
            {orbitas.map((r) => <circle key={r} cx={0} cy={0} r={r} fill="none" stroke="#15171c" strokeOpacity={0.07} strokeDasharray="3 6" />)}
            {/* ramas, áreas y árboles: cada línea sale y llega derecho, sin cruzar por debajo de otras cajas */}
            {[...cajas.values()].map((k) => {
              const n = porId.get(k.id);
              const padre = n?.padre_id ? cajas.get(n.padre_id) : undefined;
              if (!n || !padre) return null;
              return <path key={`r-${k.id}`} d={enlaceRadial(padre, k)} fill="none" stroke={colorDe.get(k.id)} strokeOpacity={0.45}
                strokeWidth={GROSOR[n.tipo as keyof typeof GROSOR] ?? 2.5} strokeLinecap="round" />;
            })}
            {/* árboles que comparten temas */}
            {curvas.map((e) => {
              const activo = sobre === e.a || sobre === e.b;
              return (
                <path key={`${e.a}-${e.b}`} d={e.d} fill="none" stroke={activo ? "#f2582a" : "#15171c"} strokeLinecap="round"
                  strokeWidth={r1(1 + (e.n / maxEnlace) * 3)} strokeDasharray={activo ? "8 6" : "1 7"}
                  opacity={sobre ? (activo ? 0.9 : 0.04) : 0.22} />
              );
            })}
          </g>
        </svg>

        {[...cajas.values()].map((k) => {
          const n = porId.get(k.id)!;
          const x = k.x + dx, y = k.y + dy;
          const col = colorDe.get(k.id) ?? "#15171c";
          const av = sumado.get(k.id);
          const p = pct(av);
          if (n.tipo === "raiz")
            return (
              <div key={k.id} className="absolute grid place-items-center rounded-full bg-texto text-center text-white shadow-[0_0_0_10px_rgb(17_19_24/0.06),0_0_60px_10px_rgb(139_92_246/0.25)]" style={{ left: x, top: y, width: k.w, height: k.h }}>
                <div>
                  <p className="text-3xl">{n.icono ?? "🌌"}</p>
                  <p className="text-sm font-bold">{n.titulo}</p>
                  <p className="cifra text-xs text-white/70">{p}% · {av?.total ?? 0} temas</p>
                </div>
              </div>
            );
          if (n.tipo === "rama" || n.tipo === "area")
            return (
              <div key={k.id} className={`absolute flex flex-col justify-center rounded-2xl border-2 px-4 text-center ${n.tipo === "rama" ? "shadow-[3px_3px_0_#15171c]" : "bg-panel"}`}
                style={{ left: x, top: y, width: k.w, height: k.h, borderColor: col, background: n.tipo === "rama" ? `${col}22` : undefined }}>
                <p className={`font-bold leading-tight text-texto ${n.tipo === "rama" ? "text-[15px]" : "text-[13px]"}`}>{n.icono} {n.titulo}</p>
                <p className="cifra mt-1 text-[11px] text-suave">{p}% · {av?.total ?? 0} temas</p>
              </div>
            );
          const semilla = !av || av.total === 0;
          return (
            <Link key={k.id} href={`/estudio/arbol/${k.id}`} onPointerEnter={() => setSobre(k.id)} onPointerLeave={() => setSobre(null)}
              className={`absolute flex flex-col items-center justify-center rounded-2xl border-2 px-3 text-center transition hover:-translate-y-1 hover:shadow-[4px_5px_0_#15171c] ${semilla ? "border-dashed bg-panel/80" : "bg-panel shadow-[2px_2px_0_#15171c]"}`}
              style={{ left: x, top: y, width: k.w, height: k.h, borderColor: semilla ? "#959aa5" : "#15171c" }}>
              <Anillo pct={p} color={col}><span className="text-lg">{n.icono ?? "🌱"}</span></Anillo>
              <p className="mt-1 line-clamp-2 text-[12px] font-semibold leading-tight text-texto">{n.titulo}</p>
              <p className="cifra text-[10px] text-tenue">{semilla ? "semilla" : `${p}% · ${av!.total}`}</p>
            </Link>
          );
        })}
      </Lienzo>

      {/* Lista (cómoda en el celular) */}
      <div className="grid gap-3 md:grid-cols-2">
        {(hijos.get(raiz.id) ?? []).map((ramaId) => {
          const rama = porId.get(ramaId)!;
          const col = rama.color ?? "#15171c";
          const arboles: NodoUniverso[] = [];
          const juntar = (id: string) => (hijos.get(id) ?? []).forEach((h) => { const x = porId.get(h)!; if (x.tipo === "arbol") arboles.push(x); else juntar(h); });
          juntar(ramaId);
          return (
            <section key={ramaId} className="tarjeta">
              <div className="flex items-center justify-between gap-2">
                <h3 className="display text-lg text-texto">{rama.icono} {rama.titulo}</h3>
                <span className="cifra text-sm" style={{ color: col }}>{pct(sumado.get(ramaId))}%</span>
              </div>
              {rama.descripcion && <p className="mt-1 text-xs text-tenue">{rama.descripcion}</p>}
              <ul className="mt-3 space-y-1.5">
                {arboles.map((a) => {
                  const av = sumado.get(a.id);
                  return (
                    <li key={a.id}>
                      <Link href={`/estudio/arbol/${a.id}`} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-panel-2">
                        <span className="w-6 text-center">{a.icono ?? "🌱"}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm text-texto">{a.titulo}</span>
                          <span className="mt-1 block h-1 overflow-hidden rounded-full bg-panel-3"><span className="block h-full" style={{ width: `${pct(av)}%`, background: colorDe.get(a.id) ?? col }} /></span>
                        </span>
                        <span className="cifra w-16 text-right text-[11px] text-tenue">{av?.total ? `${av.hechos}/${av.total}` : "semilla"}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Anillo({ pct, color, children }: { pct: number; color: string; children: React.ReactNode }) {
  const r = 17, c = 2 * Math.PI * r;
  return (
    <div className="relative grid size-10 place-items-center">
      <svg width={40} height={40} className="absolute -rotate-90">
        <circle cx={20} cy={20} r={r} stroke="var(--color-panel-3)" strokeWidth={4} fill="none" />
        <circle cx={20} cy={20} r={r} stroke={color} strokeWidth={4} fill="none" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} />
      </svg>
      {children}
    </div>
  );
}
