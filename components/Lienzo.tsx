"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

type Camara = { x: number; y: number; k: number };
const MIN = 0.15;
const MAX = 2.2;
const limitar = (k: number) => Math.min(MAX, Math.max(MIN, k));

/**
 * Lienzo infinito: arrastrar mueve, Ctrl + rueda o pellizco acerca, la rueda sola desplaza.
 * `contenido` es el tamaño del dibujo; `foco` centra la cámara en un punto cuando cambia `foco.n`.
 * `clave` vuelve a encuadrar todo cuando cambia (por ejemplo, al cambiar de vista).
 */
export function Lienzo({ contenido, foco, clave, alto = "min(78vh, 900px)", legible = 0.72, children, barra }: {
  contenido: { w: number; h: number };
  legible?: number;
  foco?: { x: number; y: number; n: number } | null;
  clave?: string;
  alto?: string;
  children: React.ReactNode;
  barra?: React.ReactNode;
}) {
  const marco = useRef<HTMLDivElement>(null);
  const [cam, setCam] = useState<Camara>({ x: 0, y: 0, k: 1 });
  const [arrastrando, setArrastrando] = useState(false);
  const punteros = useRef(new Map<number, { x: number; y: number }>());
  const movido = useRef(false);
  const pellizco = useRef<{ d: number; k: number } | null>(null);

  /** `todo`: que quepa todo aunque quede pequeño. Si no, no baja de un tamaño legible y centra el dibujo. */
  const encuadrar = useCallback((todo = true) => {
    const r = marco.current?.getBoundingClientRect();
    if (!r || !contenido.w) return;
    const ajuste = Math.min((r.width - 48) / contenido.w, (r.height - 48) / contenido.h, 1);
    const k = limitar(todo ? ajuste : Math.min(1, Math.max(ajuste, legible)));
    setCam({ k, x: (r.width - contenido.w * k) / 2, y: todo ? Math.max(24, (r.height - contenido.h * k) / 2) : (r.height - contenido.h * k) / 2 });
  }, [contenido.w, contenido.h, legible]);

  // Al cargar y al cambiar de vista: tamaño legible, centrado.
  useLayoutEffect(() => {
    encuadrar(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);

  // Centrar en un nodo (búsqueda, enlace directo, conexión).
  useEffect(() => {
    if (!foco) return;
    const r = marco.current?.getBoundingClientRect();
    if (!r) return;
    setCam((c) => {
      const k = Math.max(c.k, 0.85);
      return { k, x: r.width / 2 - foco.x * k, y: r.height / 2.4 - foco.y * k };
    });
  }, [foco]);

  const zoomEn = useCallback((mx: number, my: number, factor: number) => {
    setCam((c) => {
      const k = limitar(c.k * factor);
      return { k, x: mx - ((mx - c.x) * k) / c.k, y: my - ((my - c.y) * k) / c.k };
    });
  }, []);

  // Rueda: con Ctrl (o pellizco del touchpad) acerca. Sin Ctrl no se toca: la página sigue bajando normal.
  useEffect(() => {
    const el = marco.current;
    if (!el) return;
    const rueda = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomEn(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * 0.0022));
    };
    el.addEventListener("wheel", rueda, { passive: false });
    return () => el.removeEventListener("wheel", rueda);
  }, [zoomEn]);

  const abajo = (e: React.PointerEvent) => {
    punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    movido.current = false;
    if (punteros.current.size === 2) {
      const [a, b] = [...punteros.current.values()];
      pellizco.current = { d: Math.hypot(a.x - b.x, a.y - b.y), k: cam.k };
    }
  };
  const mover = (e: React.PointerEvent) => {
    const antes = punteros.current.get(e.pointerId);
    if (!antes) return;
    const ahora = { x: e.clientX, y: e.clientY };
    punteros.current.set(e.pointerId, ahora);
    if (punteros.current.size === 2 && pellizco.current) {
      const [a, b] = [...punteros.current.values()];
      const r = marco.current!.getBoundingClientRect();
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const k = limitar((pellizco.current.k * d) / pellizco.current.d);
      zoomEn((a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top, k / cam.k);
      movido.current = true;
      return;
    }
    const dx = ahora.x - antes.x;
    const dy = ahora.y - antes.y;
    if (!movido.current && Math.hypot(dx, dy) < 3) return;
    if (!movido.current) {
      movido.current = true;
      setArrastrando(true);
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
    setCam((c) => ({ ...c, x: c.x + dx, y: c.y + dy }));
  };
  const arriba = (e: React.PointerEvent) => {
    punteros.current.delete(e.pointerId);
    if (punteros.current.size < 2) pellizco.current = null;
    if (!punteros.current.size) setArrastrando(false);
  };

  const centro = () => {
    const r = marco.current!.getBoundingClientRect();
    return [r.width / 2, r.height / 2] as const;
  };

  return (
    <div ref={marco}
      className={`relative select-none overflow-hidden rounded-[1.75rem] bg-panel shadow-[0_1px_2px_rgb(17_19_24/0.04),0_8px_24px_-12px_rgb(17_19_24/0.08)] ${arrastrando ? "cursor-grabbing" : "cursor-grab"}`}
      style={{ height: alto, touchAction: "none", backgroundImage: "radial-gradient(rgb(17 19 24 / 0.09) 1px, transparent 1px)", backgroundSize: `${18 * cam.k}px ${18 * cam.k}px`, backgroundPosition: `${cam.x}px ${cam.y}px` }}
      onPointerDown={abajo} onPointerMove={mover} onPointerUp={arriba} onPointerCancel={arriba}
      // Si fue un arrastre, el clic no debe abrir el nodo donde se soltó.
      onClickCapture={(e) => { if (movido.current) { e.stopPropagation(); e.preventDefault(); movido.current = false; } }}>
      <div className="absolute left-0 top-0 origin-top-left"
        style={{ width: contenido.w, height: contenido.h, transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.k})`, transition: arrastrando ? "none" : "transform .35s cubic-bezier(.2,.7,.2,1)" }}>
        {children}
      </div>

      {barra && <div className="absolute left-3 top-3 z-10 flex flex-wrap items-center gap-2" onPointerDown={(e) => e.stopPropagation()}>{barra}</div>}

      <div className="absolute bottom-3 right-3 z-10 flex flex-col overflow-hidden rounded-2xl bg-panel shadow-[0_6px_20px_-8px_rgb(17_19_24/0.35)]" onPointerDown={(e) => e.stopPropagation()}>
        <button type="button" onClick={() => zoomEn(...centro(), 1.25)} className="grid size-10 place-items-center text-lg text-texto hover:bg-panel-2" aria-label="Acercar">＋</button>
        <button type="button" onClick={() => zoomEn(...centro(), 0.8)} className="grid size-10 place-items-center border-y border-linea text-lg text-texto hover:bg-panel-2" aria-label="Alejar">－</button>
        <button type="button" onClick={() => encuadrar(true)} className="grid size-10 place-items-center text-sm text-texto hover:bg-panel-2" aria-label="Ver todo" title="Ver todo">⤢</button>
      </div>
      <p className="pointer-events-none absolute bottom-3 left-4 z-10 hidden text-[11px] text-tenue sm:block">Arrastra para moverte · Ctrl + rueda para acercar</p>
    </div>
  );
}
