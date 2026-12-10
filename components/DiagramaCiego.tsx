"use client";
import { useEffect, useMemo, useRef, useState, type PointerEvent as EventoPuntero, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CLASE_ANCHO, estiloAncho, useMermaid } from "./Diagrama";
import { barajar, igualar, igualarFlechas, leerCajas, leerFlechas, norma, pintarCajas, pintarFlechas, type Info } from "@/lib/rompecabezas";

/**
 * Diagrama a ciegas. Dos formas de practicar:
 * - Armar (por defecto): las cajas quedan vacías y sus textos, revueltos abajo. Arrastras
 *   cada pieza a su caja y compruebas. Todas las cajas miden lo mismo, así que el tamaño no delata nada.
 * - Flechas: las cajas se ven; lo que falta son los verbos de las flechas. Se arrastran igual.
 * - De memoria: cada caja tapada con «❓ n»; dices qué va y la tocas para comprobar.
 * Si el diagrama no tiene cajas que tapar (o tiene un error), muestra `siVacio` (por
 * defecto, nada): nunca deja ver la respuesta.
 */
export function DiagramaCiego({ codigo, siVacio = null }: { codigo: string; siVacio?: ReactNode }) {
  const igual = useMemo(() => igualar(codigo), [codigo]);
  const parejo = useMermaid(igual?.codigo ?? codigo);
  const infoParejo = useMemo(() => (parejo.svg ? leerCajas(parejo.svg, igual) : null), [parejo.svg, igual]);
  // Si el dibujo con cajas iguales no sirve, se usa el original: las cajas miden distinto, pero funciona.
  const respaldo = igual !== null && (parejo.fallo || (parejo.svg !== null && infoParejo === null));
  const original = useMermaid(respaldo ? codigo : null);
  const infoOriginal = useMemo(() => (original.svg ? leerCajas(original.svg, null) : null), [original.svg]);
  const [modo, setModo] = useState<"armar" | "flechas" | "memoria">("armar");
  // Flechas en blanco: otro dibujo, con todas las palabras de las flechas del mismo largo.
  const flechas = useMemo(() => igualarFlechas(codigo), [codigo]);
  const dibFlechas = useMermaid(modo === "flechas" && flechas ? flechas.codigo : null);
  const infoFlechas = useMemo(
    () => (dibFlechas.svg && flechas ? leerFlechas(dibFlechas.svg, flechas) : null),
    [dibFlechas.svg, flechas],
  );

  const svg = respaldo ? original.svg : parejo.svg;
  const info = respaldo ? infoOriginal : infoParejo;
  const fallo = respaldo ? original.fallo : parejo.fallo;

  if (fallo || info?.length === 0) return siVacio;
  if (!svg || !info) return <div className="h-40 animate-pulse rounded-2xl bg-panel-2" aria-label="Preparando el diagrama" />;

  const pestana = (m: typeof modo, texto: string) => (
    <button type="button" aria-pressed={modo === m} onClick={() => setModo(m)}
      className={`rounded-full px-3 py-1 font-semibold transition ${modo === m ? "bg-texto text-white" : "text-suave hover:text-texto"}`}>
      {texto}
    </button>
  );

  return (
    <div className="rounded-2xl border border-linea bg-panel p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-texto">
          {modo === "armar" ? "🧩 Arma el diagrama" : modo === "flechas" ? "➡️ Completa las flechas" : "🧠 Complétalo de memoria"}
        </p>
        <div role="group" aria-label="Forma de practicar" className="flex rounded-full bg-panel-2 p-0.5 text-xs">
          {pestana("armar", "Armar")}
          {flechas && pestana("flechas", "Flechas")}
          {pestana("memoria", "De memoria")}
        </div>
      </div>
      {modo === "armar" ? (
        <Armar key={svg} svg={svg} info={info} />
      ) : modo === "memoria" ? (
        <DeMemoria key={svg} svg={svg} info={info} />
      ) : dibFlechas.fallo || (dibFlechas.svg && !infoFlechas) ? (
        <p className="mt-2 text-xs text-suave">Este diagrama no tiene flechas para completar. Prueba con «Armar».</p>
      ) : dibFlechas.svg && infoFlechas ? (
        <Armar key={dibFlechas.svg} svg={dibFlechas.svg} info={infoFlechas} flechas />
      ) : (
        <div className="mt-2 h-40 animate-pulse rounded-2xl bg-panel-2" aria-label="Preparando el diagrama" />
      )}
    </div>
  );
}

/** La caja del diagrama que hay bajo un elemento, o null. */
const cajaDe = (t: EventTarget | Element | null | undefined) => {
  const x = (t as Element | null)?.closest?.("[data-caja]");
  return x ? Number(x.getAttribute("data-caja")) : null;
};

/** El dibujo con sus cajas tocables (con el dedo, el ratón o Enter). */
function Figura({ svg, html, alTocar, alPresionar, elegida = false }: {
  svg: string;
  html: string;
  alTocar: (i: number) => void;
  /** Al apoyar el dedo sobre una caja: para arrastrar la pieza que tiene. */
  alPresionar?: (e: EventoPuntero, i: number) => void;
  elegida?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const foco = useRef<number | null>(null);
  // Cada cambio redibuja el SVG: si ibas con el teclado, el foco vuelve a la misma caja.
  useEffect(() => {
    if (foco.current !== null) ref.current?.querySelector<SVGElement>(`[data-caja="${foco.current}"]`)?.focus();
  }, [html]);
  return (
    <figure
      ref={ref}
      style={estiloAncho(svg)}
      className={`diagrama-ciego mt-2 ${CLASE_ANCHO} ${alPresionar ? "select-none" : ""}`}
      data-elegida={elegida ? "" : undefined}
      onPointerDown={(e) => {
        const i = cajaDe(e.target);
        if (i !== null) alPresionar?.(e, i);
      }}
      onClick={(e) => {
        const i = cajaDe(e.target);
        foco.current = null;
        if (i !== null) alTocar(i);
      }}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        const i = cajaDe(e.target);
        if (i === null) return;
        e.preventDefault();
        foco.current = i;
        alTocar(i);
      }}
      // Mermaid en modo estricto limpia el SVG con DOMPurify; aquí solo se cambian textos y atributos.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

/**
 * Rompecabezas: las piezas revueltas abajo; arrastras cada una hasta su caja (o la tocas y
 * luego tocas la caja). Una pieza puesta se puede arrastrar a otra caja (se intercambian) o
 * fuera del diagrama (vuelve abajo). Con `flechas`, los huecos son las palabras de las flechas.
 */
function Armar({ svg, info, flechas = false }: { svg: string; info: Info[]; flechas?: boolean }) {
  const hueco = flechas ? "flecha" : "caja";
  const total = info.length;
  const todas = useMemo(() => info.map((_, i) => i), [info]);
  const [semilla, setSemilla] = useState(() => Math.random());
  const orden = useMemo(() => barajar(todas, semilla), [todas, semilla]);
  /** Qué pieza hay en cada caja (la pieza `p` es el texto de la caja `p`). */
  const [puestas, setPuestas] = useState<(number | null)[]>(() => todas.map(() => null));
  const [fijas, setFijas] = useState<ReadonlySet<number>>(() => new Set());
  const [falladas, setFalladas] = useState<ReadonlySet<number>>(() => new Set());
  const [recien, setRecien] = useState<ReadonlySet<number>>(() => new Set());
  const [elegida, setElegida] = useState<number | null>(null);
  const [intentos, setIntentos] = useState(0);
  const [final, setFinal] = useState<"armado" | "solucion" | null>(null);
  const [aviso, setAviso] = useState("");
  // Arrastre: la pieza que va en el aire, de qué caja salió y sobre qué caja está.
  const [volando, setVolando] = useState<{ pieza: number; desde: number | null; x: number; y: number } | null>(null);
  const [sobre, setSobre] = useState<number | null>(null);
  const fantasma = useRef<HTMLDivElement>(null);
  const finArrastre = useRef(0);
  const cortarArrastre = useRef<(() => void) | null>(null);
  useEffect(() => {
    const cortar = cortarArrastre;
    return () => cortar.current?.();
  }, []);

  const levantada = volando?.desde ?? null;
  const html = useMemo(
    () =>
      (flechas ? pintarFlechas : pintarCajas)(svg, info, (i) => {
        const p = puestas[i];
        const extra = [...(i === sobre ? ["sobre"] : []), ...(i === levantada ? ["levantada"] : [])];
        if (p === null) return { texto: "❓", grande: !flechas, marcas: ["vacia", ...(falladas.has(i) ? ["fallo"] : []), ...extra], nombre: flechas ? "Flecha sin verbo" : "Caja vacía" };
        const texto = info[p].real;
        if (final === "solucion") return { texto, marcas: ["vista"], nombre: texto };
        if (fijas.has(i)) return { texto, marcas: recien.has(i) ? ["bien", "nueva"] : ["bien"], nombre: `Bien puesta: ${texto}` };
        return { texto, marcas: ["puesta", ...extra], nombre: `Pusiste: ${texto}. Arrástrala a otra caja o tócala para sacarla.` };
      }),
    [svg, info, flechas, puestas, fijas, falladas, recien, final, sobre, levantada],
  );

  const enCaja = new Set(puestas.filter((p): p is number => p !== null));
  const bandeja = orden.filter((p) => !enCaja.has(p));
  /** El clic que llega justo después de soltar una pieza no cuenta como toque. */
  const recienSoltada = () => Date.now() - finArrastre.current < 400;

  /** Pone la pieza en la caja `i` (o la devuelve abajo si `i` es null). Entre dos cajas, se intercambian. */
  function colocar(pieza: number, i: number | null, desde: number | null) {
    setRecien(new Set());
    setElegida(null);
    setAviso("");
    if (i === desde) return;
    const ps = [...puestas];
    if (desde !== null) ps[desde] = null;
    if (i !== null) {
      const habia = ps[i];
      ps[i] = pieza;
      if (desde !== null && habia !== null) ps[desde] = habia;
    }
    setPuestas(ps);
    if (i !== null && falladas.has(i)) setFalladas(new Set([...falladas].filter((k) => k !== i)));
  }

  /** Toque sobre una caja: pone la pieza elegida, o saca la que había para llevarla a otra. */
  function tocar(i: number) {
    if (final || fijas.has(i) || recienSoltada()) return;
    if (elegida !== null) return colocar(elegida, i, null);
    const actual = puestas[i];
    if (actual === null) return setAviso("Arrastra una pieza hasta aquí.");
    setRecien(new Set());
    setPuestas(puestas.map((p, k) => (k === i ? null : p)));
    setElegida(actual);
    setAviso("");
  }

  /** Empieza a arrastrar una pieza (de la bandeja, o de la caja `desde`). Si casi no se mueve, es un toque. */
  function empezar(e: EventoPuntero, pieza: number, desde: number | null) {
    if (final || (e.pointerType === "mouse" && e.button !== 0)) return;
    cortarArrastre.current?.();
    const id = e.pointerId;
    const inicio = { x: e.clientX, y: e.clientY };
    const ultimo = { ...inicio };
    let activo = false;
    let caja: number | null = null;
    let cuadro = 0;
    const revisar = () => {
      const i = cajaDe(document.elementFromPoint(ultimo.x, ultimo.y));
      const libre = i !== null && !fijas.has(i) ? i : null;
      if (libre !== caja) {
        caja = libre;
        setSobre(libre);
      }
    };
    // Si llevas la pieza al borde de la pantalla, la página se desliza sola.
    const paso = () => {
      const dy = ultimo.y < 90 ? -12 : ultimo.y > window.innerHeight - 50 && ultimo.y > inicio.y ? 12 : 0;
      if (dy) {
        window.scrollBy(0, dy);
        revisar();
      }
      cuadro = requestAnimationFrame(paso);
    };
    const mover = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return;
      ultimo.x = ev.clientX;
      ultimo.y = ev.clientY;
      if (!activo) {
        if (Math.hypot(ultimo.x - inicio.x, ultimo.y - inicio.y) < 8) return;
        activo = true;
        setElegida(null);
        setAviso("");
        setVolando({ pieza, desde, x: ultimo.x, y: ultimo.y });
        cuadro = requestAnimationFrame(paso);
      }
      if (fantasma.current) fantasma.current.style.transform = `translate(${ultimo.x}px, ${ultimo.y}px)`;
      revisar();
    };
    const terminar = (ev?: PointerEvent) => {
      if (ev && ev.pointerId !== id) return;
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", terminar);
      window.removeEventListener("pointercancel", terminar);
      cancelAnimationFrame(cuadro);
      cortarArrastre.current = null;
      if (!activo) return;
      finArrastre.current = Date.now();
      setVolando(null);
      setSobre(null);
      if (ev?.type === "pointerup" && (caja !== null || desde !== null)) colocar(pieza, caja, desde);
    };
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", terminar);
    window.addEventListener("pointercancel", terminar);
    cortarArrastre.current = () => terminar();
  }

  function comprobar() {
    const bien = new Set(fijas);
    const nuevas = new Set<number>();
    const malas = new Set<number>();
    puestas.forEach((p, i) => {
      if (p === null || fijas.has(i)) return;
      if (norma(info[p].real) === norma(info[i].real)) {
        bien.add(i);
        nuevas.add(i);
      } else malas.add(i);
    });
    setIntentos(intentos + 1);
    setFijas(bien);
    setRecien(nuevas);
    setFalladas(malas);
    setPuestas(puestas.map((p, i) => (malas.has(i) ? null : p)));
    setElegida(null);
    if (bien.size === total) {
      setFinal("armado");
      setAviso("");
    } else
      setAviso(`✓ ${bien.size} de ${total} en su lugar. ${malas.size === 1 ? "La que no encajaba volvió abajo." : `Las ${malas.size} que no encajaban volvieron abajo.`}`);
  }

  function solucion() {
    setPuestas(todas);
    setFijas(new Set(todas));
    setRecien(new Set());
    setFalladas(new Set());
    setElegida(null);
    setFinal("solucion");
    setAviso("");
  }

  function otraVez() {
    setSemilla(Math.random());
    setPuestas(todas.map(() => null));
    setFijas(new Set());
    setRecien(new Set());
    setFalladas(new Set());
    setElegida(null);
    setIntentos(0);
    setFinal(null);
    setAviso("");
  }

  return (
    <>
      {!final && (
        // Dos líneas fijas en el celular: si el texto se acorta al arrastrar, el diagrama no debe moverse bajo el dedo.
        <p className="min-h-8 text-xs text-suave md:min-h-0">
          {volando ? (
            `Suéltala en su ${hueco}.`
          ) : elegida !== null ? (
            <>Ahora toca la {hueco} donde va <b className="font-semibold text-texto">«{info[elegida].real}»</b>.</>
          ) : (
            flechas
              ? "Arrastra cada verbo hasta su flecha. Las cajas son las pistas."
              : "Arrastra cada pieza hasta su caja. Las palabras de las flechas son pistas."
          )}
        </p>
      )}
      <Figura
        svg={svg}
        html={html}
        alTocar={tocar}
        elegida={elegida !== null}
        alPresionar={(e, i) => {
          const p = puestas[i];
          if (p !== null && !fijas.has(i)) empezar(e, p, i);
        }}
      />
      {final ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-panel-2 px-3 py-2.5">
          <p className="text-sm font-semibold text-texto">
            {final === "solucion" ? "Así queda armado." : intentos === 1 ? "🎉 ¡Armado al primer intento!" : `✓ Armado en ${intentos} intentos.`}
          </p>
          <button type="button" onClick={otraVez} className="boton-fantasma ml-auto px-3.5 py-1.5 text-xs">↺ Otra vez</button>
        </div>
      ) : (
        // En el celular las piezas quedan pegadas abajo (sobre el menú) mientras recorres el diagrama.
        <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 -mx-1 mt-2 rounded-2xl bg-panel/95 p-1 backdrop-blur md:bottom-3">
          {bandeja.length > 0 && (
            <ul aria-label="Piezas" className="flex max-h-[32vh] flex-wrap gap-1.5 overflow-y-auto p-1">
              {bandeja.map((p) => (
                <li key={p}>
                  <button
                    type="button"
                    aria-pressed={elegida === p}
                    onPointerDown={(e) => empezar(e, p, null)}
                    onClick={() => {
                      if (recienSoltada()) return;
                      setElegida(elegida === p ? null : p);
                      setAviso("");
                    }}
                    className={`touch-none select-none rounded-xl border px-2.5 py-1.5 text-left text-xs font-medium leading-snug text-texto transition [-webkit-touch-callout:none] active:scale-95 md:cursor-grab md:px-3 md:py-2 md:text-[13px] ${
                      volando?.pieza === p
                        ? "border-dashed border-linea-2 bg-panel-2 opacity-40"
                        : elegida === p
                          ? "border-oro bg-oro/10 shadow-[0_0_0_3px_rgb(242_88_42/0.2)]"
                          : "border-linea-2 bg-panel hover:border-suave"
                    }`}
                  >
                    {info[p].real}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-2 px-1 pb-1 pt-1.5">
            <span className="text-xs text-tenue" aria-live="polite">{aviso || `${enCaja.size} de ${total} ${hueco}s`}</span>
            <div className="ml-auto flex gap-1.5">
              {intentos > 0 && (
                <button type="button" onClick={solucion} className="boton-fantasma px-3 py-1.5 text-xs">Ver solución</button>
              )}
              <button type="button" onClick={comprobar} disabled={enCaja.size < total} className="boton px-3.5 py-1.5 text-xs disabled:opacity-40">
                Comprobar
              </button>
            </div>
          </div>
        </div>
      )}
      {volando &&
        // La pieza que llevas: sigue al dedo, un poco más arriba para que se vea.
        createPortal(
          <div ref={fantasma} aria-hidden className="pointer-events-none fixed left-0 top-0 z-[70]"
            style={{ transform: `translate(${volando.x}px, ${volando.y}px)` }}>
            <div className="w-max max-w-[14rem] -translate-x-1/2 -translate-y-[calc(100%+14px)] -rotate-2 rounded-xl border-2 border-oro bg-panel px-3 py-2 text-[13px] font-semibold leading-snug text-texto shadow-[0_14px_30px_-10px_rgb(17_19_24/0.45)]">
              {info[volando.pieza].real}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/** Cada caja tapada con «❓ n»: dices qué va y la tocas para comprobar. */
function DeMemoria({ svg, info }: { svg: string; info: Info[] }) {
  const total = info.length;
  const [vistas, setVistas] = useState<ReadonlySet<number>>(() => new Set());
  const [nueva, setNueva] = useState<number | null>(null);
  const html = useMemo(
    () =>
      pintarCajas(svg, info, (i) =>
        vistas.has(i)
          ? { texto: info[i].real, marcas: i === nueva ? ["vista", "nueva"] : ["vista"], nombre: `Caja ${i + 1}: ${info[i].real}` }
          : { texto: `❓ ${i + 1}`, grande: true, marcas: ["oculta"], nombre: `Caja ${i + 1}, tapada. Toca para destaparla.` },
      ),
    [svg, info, vistas, nueva],
  );
  const faltan = info.map((_, i) => i).filter((i) => !vistas.has(i));
  const ver = (i: number) => {
    if (vistas.has(i)) return;
    setVistas(new Set(vistas).add(i));
    setNueva(i);
  };

  return (
    <>
      <p className="text-xs text-suave">Di en voz alta qué va en cada ❓. Luego toca la caja para comprobar.</p>
      <Figura svg={svg} html={html} alTocar={ver} />
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-panel-3">
        <div className="h-full rounded-full bg-menta transition-all" style={{ width: `${((total - faltan.length) / total) * 100}%` }} />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="text-xs text-tenue">{faltan.length ? `${total - faltan.length} de ${total} cajas` : "✓ Completo"}</span>
        <div className="ml-auto flex gap-1.5">
          {faltan.length > 0 ? (
            <>
              <button type="button" onClick={() => ver(faltan[0])} className="boton px-3.5 py-1.5 text-xs">Ver la {faltan[0] + 1}</button>
              <button type="button" onClick={() => { setVistas(new Set(info.map((_, i) => i))); setNueva(null); }}
                className="boton-fantasma px-3.5 py-1.5 text-xs">Ver todas</button>
            </>
          ) : (
            <button type="button" onClick={() => { setVistas(new Set()); setNueva(null); }} className="boton-fantasma px-3.5 py-1.5 text-xs">↺ Tapar otra vez</button>
          )}
        </div>
      </div>
    </>
  );
}
