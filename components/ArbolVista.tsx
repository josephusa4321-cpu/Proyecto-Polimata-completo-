"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Lienzo } from "./Lienzo";
import { PanelNodo, type ArbolInfo } from "./PanelNodo";
import { RutaArbol } from "./RutaArbol";
import { cambiarEstadoNodo, cambiarEstadoVarios } from "@/app/acciones";
import { altoCaja, disponerMapa, disponerRadial, FUERZA, limites, r1, type Caja, type Conexion, type Estado, type Nodo } from "@/lib/universo";

export type NodoLigero = Pick<Nodo, "id" | "padre_id" | "tipo" | "titulo" | "codigo" | "orden" | "estado" | "icono">;
/** Bloques automáticos para materias con cientos de temas seguidos (no existen en la base de datos). */
export type NodoVista = NodoLigero & { bloque?: { hijos: string[]; desde: number; hasta: number } };

/** «ruta»: hoja de ruta en zigzag (la principal). «ramas» y «radial»: el mapa en el lienzo. */
type Vista = "ruta" | "ramas" | "radial";
const VISTAS: { valor: Vista; texto: string }[] = [
  { valor: "ruta", texto: "🧭 Ruta" },
  { valor: "ramas", texto: "🌿 Ramas" },
  { valor: "radial", texto: "🌌 Radial" },
];

const MAX_HIJOS = 30;
const BLOQUE = 25;
const ANCHO = { arbol: 250, seccion: 230, tema: 220, reto: 220 } as const;

const FONDO: Record<Estado, string> = {
  pendiente: "",
  aprendiendo: "!bg-[#ffc8a8]",
  hecho: "!bg-[#b9ecd0] text-texto/70 line-through decoration-menta decoration-2",
  saltado: "!bg-panel-2 text-tenue opacity-60",
};
const BASE: Record<string, string> = {
  seccion: "bg-[#ffe14d] font-semibold shadow-[2px_2px_0_#15171c]",
  tema: "bg-[#fff0b3]",
  reto: "bg-[#ece3ff]",
};

const normalizar = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function ArbolVista({ arbol, nodos: iniciales, conexiones: conexionesIniciales, ruta, arboles, inicial }: {
  arbol: Nodo;
  nodos: NodoLigero[];
  conexiones: Conexion[];
  ruta: { id: string; titulo: string; icono: string | null }[];
  arboles: Record<string, ArbolInfo>;
  inicial?: string | null;
}) {
  const [nodos, setNodos] = useState(iniciales);
  const [conexiones, setConexiones] = useState(conexionesIniciales);
  const [vista, setVista] = useState<Vista>("ruta");
  const [focoRuta, setFocoRuta] = useState<{ id: string; n: number } | null>(null);
  const [todoAbierto, setTodoAbierto] = useState(false);
  const [verConexiones, setVerConexiones] = useState(true);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [foco, setFoco] = useState<{ x: number; y: number; n: number } | null>(null);
  const [enfocar, setEnfocar] = useState<string | null>(inicial ?? null);
  const [centrar, setCentrar] = useState<string | null>(null); // al abrir una rama, la cámara va hacia ella
  const [, iniciar] = useTransition();
  const contador = useRef(0);
  const color = arbol.color ?? "#3b7ddd";

  /* ---------- Estructura (con bloques automáticos) ---------- */
  const { porId, hijosDe, padreDe } = useMemo(() => {
    const porId = new Map<string, NodoVista>(nodos.map((n) => [n.id, n]));
    const reales = new Map<string, NodoLigero[]>();
    for (const n of nodos) if (n.padre_id && n.id !== arbol.id) reales.set(n.padre_id, [...(reales.get(n.padre_id) ?? []), n]);
    const hijosDe = new Map<string, string[]>();
    const padreDe = new Map<string, string>();
    for (const [padre, lista] of reales) {
      lista.sort((a, b) => a.orden - b.orden);
      if (lista.length <= MAX_HIJOS) {
        hijosDe.set(padre, lista.map((n) => n.id));
        lista.forEach((n) => padreDe.set(n.id, padre));
        continue;
      }
      // Las secciones y los temas con ramas propias se quedan; solo las hojas sueltas se agrupan en bloques.
      const fijos = lista.filter((n) => n.tipo !== "tema" || reales.has(n.id));
      const hojas = lista.filter((n) => n.tipo === "tema" && !reales.has(n.id));
      fijos.forEach((n) => padreDe.set(n.id, padre));
      const grupos: string[] = fijos.map((n) => n.id);
      for (let i = 0; i < hojas.length; i += BLOQUE) {
        const parte = hojas.slice(i, i + BLOQUE);
        const id = `bloque:${padre}:${i}`;
        porId.set(id, {
          id, padre_id: padre, tipo: "seccion", codigo: null, orden: i, estado: "pendiente", icono: null,
          titulo: `${i + 1}–${i + parte.length} · ${parte[0].titulo}`,
          bloque: { hijos: parte.map((n) => n.id), desde: i + 1, hasta: i + parte.length },
        });
        hijosDe.set(id, parte.map((n) => n.id));
        parte.forEach((n) => padreDe.set(n.id, id));
        padreDe.set(id, padre);
        grupos.push(id);
      }
      hijosDe.set(padre, grupos);
    }
    return { porId, hijosDe, padreDe };
  }, [nodos, arbol.id]);

  /* ---------- Avance por subárbol ---------- */
  const resumen = useMemo(() => {
    const m = new Map<string, { total: number; hechos: number; aprendiendo: number; saltados: number; desc: number }>();
    const visitar = (id: string) => {
      const n = porId.get(id);
      const cuenta = n && !n.bloque && (n.tipo === "tema" || n.tipo === "reto");
      const r = { total: cuenta ? 1 : 0, hechos: cuenta && n.estado === "hecho" ? 1 : 0, aprendiendo: cuenta && n.estado === "aprendiendo" ? 1 : 0, saltados: cuenta && n.estado === "saltado" ? 1 : 0, desc: 0 };
      for (const h of hijosDe.get(id) ?? []) {
        const s = visitar(h);
        r.total += s.total; r.hechos += s.hechos; r.aprendiendo += s.aprendiendo; r.saltados += s.saltados; r.desc += 1 + s.desc;
      }
      m.set(id, r);
      return r;
    };
    visitar(arbol.id);
    return m;
  }, [porId, hijosDe, arbol.id]);

  /* ---------- Plegado: en árboles grandes, se abre solo hasta el segundo nivel ---------- */
  const [plegados, setPlegados] = useState<Set<string>>(() => {
    const s = new Set<string>();
    // Con más de ~40 temas se abre mostrando solo las ramas principales; cada una se despliega con su «+N».
    const grande = nodos.length > 45;
    const recorrer = (id: string, p: number) => {
      const hijos = hijosDe.get(id) ?? [];
      if (hijos.length && ((grande && p >= 1) || id.startsWith("bloque:"))) s.add(id);
      hijos.forEach((h) => recorrer(h, p + 1));
    };
    recorrer(arbol.id, 0);
    return s;
  });
  const visibles = useCallback((id: string) => (plegados.has(id) ? [] : hijosDe.get(id) ?? []), [plegados, hijosDe]);

  /* ---------- Disposición ---------- */
  const cajas = useMemo(() => {
    if (vista === "ruta") return new Map<string, Caja>(); // la ruta no usa el lienzo
    const medida = (id: string) => {
      const n = porId.get(id)!;
      const w = vista === "radial" ? (n.tipo === "arbol" ? 220 : 172) : ANCHO[n.tipo as keyof typeof ANCHO] ?? 220;
      return { w, h: altoCaja(n.titulo, w, n.tipo === "arbol" || n.tipo === "seccion") + (n.bloque ? 14 : 0) };
    };
    return vista === "ramas" ? disponerMapa(arbol.id, visibles, medida, (id) => 1 + (resumen.get(id)?.desc ?? 0)) : disponerRadial(arbol.id, visibles, medida);
  }, [vista, visibles, porId, arbol.id, resumen]);
  const lim = limites(cajas.values());
  const PAD = 70;
  const px = (c: Caja) => ({ x: c.x - lim.x0 + PAD, y: c.y - lim.y0 + PAD });
  const centro = (c: Caja) => ({ x: c.x - lim.x0 + PAD + c.w / 2, y: c.y - lim.y0 + PAD + c.h / 2 });

  // Centrar en un nodo cuando ya tiene posición (búsqueda, enlace directo).
  useEffect(() => {
    if (!enfocar) return;
    if (vista === "ruta") {
      // En la ruta no hay cámara: se abre el panel y la página baja hasta el tema.
      contador.current += 1;
      setFocoRuta({ id: enfocar, n: contador.current });
      setAbierto(enfocar);
      setEnfocar(null);
      return;
    }
    const c = cajas.get(enfocar);
    if (!c) return;
    const p = centro(c);
    contador.current += 1;
    setFoco({ ...p, n: contador.current });
    setAbierto(enfocar);
    setEnfocar(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enfocar, cajas, vista]);

  // Al desplegar una rama: llevar la cámara hacia sus hijos (sin abrir el panel).
  useEffect(() => {
    if (!centrar) return;
    const c = cajas.get(centrar);
    if (!c) return;
    const p = centro(c);
    const hacia = vista === "radial" ? 0 : c.lado === "izq" ? -170 : 170;
    contador.current += 1;
    setFoco({ x: p.x + hacia, y: p.y, n: contador.current });
    setCentrar(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [centrar, cajas]);

  /** Despliega todos los ancestros de un nodo y lo centra. */
  const irANodo = useCallback((id: string) => {
    setPlegados((s) => {
      const n = new Set(s);
      let p = padreDe.get(id);
      while (p) { n.delete(p); p = padreDe.get(p); }
      return n;
    });
    setEnfocar(id);
  }, [padreDe]);

  /* ---------- Conexiones ---------- */
  const conexionesDe = useCallback((id: string) => conexiones.filter((c) => c.desde_id === id || c.hacia_id === id), [conexiones]);
  const externas = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of conexiones) {
      if (c.desde_arbol_id !== c.hacia_arbol_id) {
        if (c.desde_arbol_id === arbol.id) m.set(c.desde_id, (m.get(c.desde_id) ?? 0) + 1);
        if (c.hacia_arbol_id === arbol.id) m.set(c.hacia_id, (m.get(c.hacia_id) ?? 0) + 1);
      }
    }
    return m;
  }, [conexiones, arbol.id]);
  const totalExternas = conexiones.filter((c) => c.desde_arbol_id !== c.hacia_arbol_id).length;

  /* ---------- Cambios de estado (optimistas) ---------- */
  const descendientes = useCallback((id: string) => {
    const ids: string[] = [];
    const pila = [...(hijosDe.get(id) ?? [])];
    while (pila.length) {
      const x = pila.pop()!;
      if (!x.startsWith("bloque:")) ids.push(x);
      pila.push(...(hijosDe.get(x) ?? []));
    }
    return ids;
  }, [hijosDe]);

  function cambiarEstado(id: string, estado: Estado) {
    const n = porId.get(id);
    if (!n || n.bloque) return;
    const nuevo = n.estado === estado ? "pendiente" : estado;
    const antes = n.estado;
    setNodos((ns) => ns.map((x) => (x.id === id ? { ...x, estado: nuevo } : x)));
    iniciar(async () => {
      const r = await cambiarEstadoNodo(id, nuevo);
      if (r.error) setNodos((ns) => ns.map((x) => (x.id === id ? { ...x, estado: antes } : x)));
    });
  }
  function cambiarEstadoTodo(id: string, estado: Estado) {
    const ids = descendientes(id);
    const n = porId.get(id);
    if (n && !n.bloque && n.tipo !== "arbol") ids.push(id);
    const copia = nodos;
    const set = new Set(ids);
    setNodos((ns) => ns.map((x) => (set.has(x.id) && x.tipo !== "arbol" ? { ...x, estado } : x)));
    iniciar(async () => {
      const r = await cambiarEstadoVarios(ids, estado);
      if (r.error) setNodos(copia);
    });
  }

  /* ---------- Búsqueda ---------- */
  const resultados = useMemo(() => {
    const q = normalizar(busqueda.trim());
    if (q.length < 2) return [];
    return nodos.filter((n) => n.id !== arbol.id && normalizar(n.titulo).includes(q)).slice(0, 8);
  }, [busqueda, nodos, arbol.id]);

  const p = resumen.get(arbol.id) ?? { total: 0, hechos: 0, aprendiendo: 0, saltados: 0, desc: 0 };
  const pct = p.total - p.saltados > 0 ? Math.round((p.hechos / (p.total - p.saltados)) * 100) : 0;
  const sel = abierto ? porId.get(abierto) ?? null : null;
  const relacionadosSel = useMemo(() => {
    if (!abierto) return new Set<string>();
    return new Set(conexionesDe(abierto).flatMap((c) => [c.desde_id, c.hacia_id]));
  }, [abierto, conexionesDe]);

  /* ---------- Dibujo ---------- */
  const lineas: React.ReactNode[] = [];
  for (const [id, c] of cajas) {
    const padre = padreDe.get(id) ?? (id === arbol.id ? null : porId.get(id)?.padre_id ?? null);
    const pc = padre ? cajas.get(padre) : null;
    if (!pc) continue;
    let d: string;
    if (vista === "ramas") {
      const a = px(pc), b = px(c);
      const izq = c.lado === "izq";
      const x1 = izq ? a.x : a.x + pc.w, y1 = a.y + pc.h / 2, x2 = izq ? b.x + c.w : b.x, y2 = b.y + c.h / 2, m = (x1 + x2) / 2;
      d = `M ${x1} ${y1} C ${m} ${y1}, ${m} ${y2}, ${x2} ${y2}`;
    } else {
      const a = centro(pc), b = centro(c);
      const o = { x: -lim.x0 + PAD, y: -lim.y0 + PAD }; // centro del universo radial
      const ra = r1(Math.hypot(a.x - o.x, a.y - o.y)), rb = r1(Math.hypot(b.x - o.x, b.y - o.y));
      const ang = c.angulo ?? 0, rm = (ra + rb) / 2;
      d = `M ${a.x} ${a.y} Q ${r1(o.x + rm * Math.cos(ang))} ${r1(o.y + rm * Math.sin(ang))} ${b.x} ${b.y}`;
    }
    lineas.push(<path key={`l-${id}`} d={d} fill="none" stroke={color} strokeOpacity={0.55} strokeWidth={Math.max(1.4, 4.2 - c.prof * 0.9)} strokeLinecap="round" />);
  }
  const arcos: React.ReactNode[] = [];
  if (verConexiones) {
    for (const cx of conexiones) {
      const A = cajas.get(cx.desde_id), B = cajas.get(cx.hacia_id);
      if (!A || !B) continue;
      const a = centro(A), b = centro(B);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y;
      const ctrl = { x: mx - dy * 0.22, y: my + dx * 0.22 };
      const activa = abierto && (cx.desde_id === abierto || cx.hacia_id === abierto);
      const prer = cx.tipo === "prerequisito";
      const stroke = prer ? "#959aa5" : FUERZA[cx.fuerza ?? "medio"].color;
      arcos.push(
        <path key={`c-${cx.id}`} d={`M ${a.x} ${a.y} Q ${ctrl.x} ${ctrl.y} ${b.x} ${b.y}`} fill="none" stroke={stroke}
          strokeWidth={activa ? 3 : 1.6} strokeDasharray={prer ? "4 5" : "8 5"} markerEnd={prer ? "url(#flecha)" : undefined}
          opacity={abierto ? (activa ? 1 : 0.12) : prer ? 0.35 : 0.6} />,
      );
    }
  }

  const barra = (
    <>
      <div className="relative">
        <input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="🔍 Buscar tema…" aria-label="Buscar tema"
          className="h-10 w-44 rounded-full border border-linea-2 bg-panel px-4 text-sm text-texto shadow-[0_6px_20px_-10px_rgb(17_19_24/0.3)] outline-none focus:w-64 focus:border-texto/40 sm:w-56" />
        {resultados.length > 0 && (
          <ul className="absolute left-0 top-12 z-20 w-80 max-w-[80vw] overflow-hidden rounded-2xl bg-panel py-1 shadow-[0_16px_40px_-12px_rgb(17_19_24/0.4)]">
            {resultados.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => { setBusqueda(""); irANodo(r.id); }}
                  className="block w-full truncate px-4 py-2 text-left text-sm text-texto hover:bg-panel-2">{r.titulo}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex rounded-full bg-panel p-1 shadow-[0_6px_20px_-10px_rgb(17_19_24/0.3)]">
        {VISTAS.map((v) => (
          <button key={v.valor} type="button" onClick={() => { setVista(v.valor); setFocoRuta(null); }}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${vista === v.valor ? "bg-texto text-white" : "text-suave hover:text-texto"}`}>
            {v.texto}
          </button>
        ))}
      </div>
      {vista === "ruta" ? (
        <button type="button" onClick={() => setTodoAbierto((v) => !v)}
          className={`rounded-full px-3 py-2 text-xs font-semibold shadow-[0_6px_20px_-10px_rgb(17_19_24/0.3)] ${todoAbierto ? "bg-texto text-white" : "bg-panel text-suave hover:text-texto"}`}>
          {todoAbierto ? "Mostrar menos" : "Ver todos los temas"}
        </button>
      ) : (
        <>
          <button type="button" onClick={() => setVerConexiones((v) => !v)}
            className={`rounded-full px-3 py-2 text-xs font-semibold shadow-[0_6px_20px_-10px_rgb(17_19_24/0.3)] ${verConexiones ? "bg-texto text-white" : "bg-panel text-suave"}`}>
            🔗 Conexiones
          </button>
          <button type="button" onClick={() => setPlegados(new Set())} className="hidden rounded-full bg-panel px-3 py-2 text-xs font-semibold text-suave shadow-[0_6px_20px_-10px_rgb(17_19_24/0.3)] hover:text-texto sm:block">Desplegar todo</button>
        </>
      )}
    </>
  );

  return (
    <div className="space-y-4">
      {/* Encabezado */}
      <section className="tarjeta">
        <nav className="flex flex-wrap items-center gap-1 text-xs text-tenue">
          <Link href="/estudio" className="hover:text-oro">🌌 Mi universo</Link>
          {ruta.filter((r) => r.id !== arbol.id).slice(1).map((r) => (
            <span key={r.id}> › {r.icono} {r.titulo}</span>
          ))}
        </nav>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="display text-3xl text-texto sm:text-4xl">{arbol.icono} {arbol.titulo}</h1>
            {arbol.descripcion && <p className="mt-2 text-sm text-suave">{arbol.descripcion}</p>}
          </div>
          <div className="text-right">
            <p className="cifra text-4xl text-texto">{pct}%</p>
            <p className="text-xs text-tenue">{p.hechos} de {p.total - p.saltados} dominados</p>
          </div>
        </div>
        <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-panel-3">
          <div className="h-full bg-menta transition-all duration-500" style={{ width: `${(p.hechos / Math.max(1, p.total)) * 100}%` }} />
          <div className="h-full bg-oro transition-all duration-500" style={{ width: `${(p.aprendiendo / Math.max(1, p.total)) * 100}%` }} />
          <div className="h-full bg-tenue/40 transition-all duration-500" style={{ width: `${(p.saltados / Math.max(1, p.total)) * 100}%` }} />
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-suave">
          <span>{p.total} temas</span>
          <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border-2 border-texto bg-[#ffc8a8]" />Aprendiendo · {p.aprendiendo}</span>
          <span className="flex items-center gap-1.5"><span className="size-3 rounded-sm border-2 border-texto bg-[#b9ecd0]" />Dominados · {p.hechos}</span>
          {totalExternas > 0 && <span className="font-semibold text-texto">🔗 {totalExternas} conexiones con otras áreas</span>}
          <span className="text-tenue">{vista === "ruta" ? "Sigue el camino en orden · toca un tema para estudiarlo" : "Toca un tema para estudiarlo · «+N» abre una rama"}</span>
        </div>
      </section>

      {vista === "ruta" ? (
        <>
          <div className="flex flex-wrap items-center gap-2">{barra}</div>
          <RutaArbol arbol={arbol} nodos={nodos} color={color} externas={externas} abierto={abierto} foco={focoRuta}
            todoAbierto={todoAbierto} abrir={setAbierto} irA={irANodo} />
        </>
      ) : (
      <Lienzo contenido={{ w: lim.w + PAD * 2, h: lim.h + PAD * 2 }} foco={foco} clave={vista} barra={barra}>
        <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={lim.w + PAD * 2} height={lim.h + PAD * 2} aria-hidden>
          <defs>
            <marker id="flecha" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#959aa5" />
            </marker>
          </defs>
          {lineas}
          {arcos}
        </svg>
        {[...cajas.values()].map((c) => {
          const n = porId.get(c.id)!;
          const { x, y } = px(c);
          const hijos = hijosDe.get(c.id) ?? [];
          const plegado = plegados.has(c.id);
          const r = resumen.get(c.id);
          const ext = externas.get(c.id) ?? 0;
          const esSel = abierto === c.id;
          const tenue = abierto && relacionadosSel.size > 0 && !relacionadosSel.has(c.id) && !esSel;
          return (
            <div key={c.id} className="absolute" style={{ left: x, top: y, width: c.w, height: c.h }}>
              {n.tipo === "arbol" ? (
                <button type="button" onClick={() => setAbierto(c.id)}
                  className="flex h-full w-full items-center justify-center gap-2 rounded-2xl px-4 text-center text-[17px] font-bold leading-tight text-white shadow-[3px_3px_0_#15171c]"
                  style={{ background: "#15171c", outline: esSel ? `4px solid ${color}55` : undefined }}>
                  <span>{n.icono}</span><span>{n.titulo}</span>
                </button>
              ) : (
                <button type="button" onClick={() => setAbierto(c.id)}
                  className={`flex h-full w-full flex-col items-center justify-center rounded-lg border-2 border-texto px-3 text-center leading-snug text-texto transition hover:-translate-y-0.5 hover:shadow-[3px_4px_0_#15171c] ${
                    n.bloque ? "border-dashed bg-panel text-[12px]" : `${BASE[n.tipo] ?? BASE.tema} ${FONDO[n.estado]} ${n.tipo === "seccion" ? "text-[14px]" : "text-[13px]"}`} ${
                    esSel ? "ring-4 ring-oro/50" : ""} ${tenue ? "opacity-30" : ""}`}>
                  <span className="line-clamp-4">{n.codigo && <span className="mr-1 font-mono text-[10px] text-texto/50 no-underline">{n.codigo}</span>}{n.titulo}</span>
                  {(n.bloque || (n.tipo === "seccion" && r && r.total > 0)) && (
                    <span className="mt-1 block h-1 w-full max-w-[150px] overflow-hidden rounded-full bg-texto/10">
                      <span className="block h-full bg-menta" style={{ width: `${r && r.total ? (r.hechos / r.total) * 100 : 0}%` }} />
                    </span>
                  )}
                </button>
              )}
              {n.estado === "hecho" && n.tipo !== "arbol" && !n.bloque && <span className="pointer-events-none absolute -right-2 -top-2 grid size-5 place-items-center rounded-full border-2 border-texto bg-white text-[10px] text-menta">✓</span>}
              {n.estado === "aprendiendo" && <span className="pointer-events-none absolute -right-2 -top-2 grid size-5 place-items-center rounded-full border-2 border-texto bg-white text-[10px] text-oro">●</span>}
              {ext > 0 && <span className="pointer-events-none absolute -left-2 -top-2 rounded-full border-2 border-texto bg-white px-1 text-[10px] font-bold text-texto">🔗{ext}</span>}
              {hijos.length > 0 && n.tipo !== "arbol" && (
                <button type="button" aria-label={plegado ? "Abrir rama" : "Cerrar rama"}
                  onClick={(e) => { e.stopPropagation(); if (plegado) setCentrar(c.id); setPlegados((s) => { const x = new Set(s); if (x.has(c.id)) x.delete(c.id); else x.add(c.id); return x; }); }}
                  className={`absolute z-[2] grid h-6 min-w-6 place-items-center rounded-full border-2 border-texto px-1 text-[10px] font-bold ${plegado ? "bg-texto text-white" : "bg-white text-texto"} ${
                    vista === "radial" ? "-bottom-3 left-1/2 -translate-x-1/2" : c.lado === "izq" ? "-left-3 top-1/2 -translate-y-1/2" : "-right-3 top-1/2 -translate-y-1/2"}`}>
                  {plegado ? `+${r?.desc ?? hijos.length}` : "−"}
                </button>
              )}
            </div>
          );
        })}
      </Lienzo>
      )}

      {sel && (
        <PanelNodo key={sel.id} nodo={sel} arbol={arbol} arboles={arboles}
          ruta={[...ruta.slice(1).map((r) => r.titulo), ...(() => { const out: string[] = []; let x = padreDe.get(sel.id); while (x && x !== arbol.id) { const nx = porId.get(x); if (nx && !nx.bloque) out.unshift(nx.titulo); x = padreDe.get(x); } return out; })()]}
          padre={(() => { const x = padreDe.get(sel.id); return x ? porId.get(x) ?? null : null; })()}
          hijos={(hijosDe.get(sel.id) ?? []).map((h) => porId.get(h)!).filter(Boolean)}
          resumen={resumen.get(sel.id) ?? null}
          conexiones={conexionesDe(sel.id)}
          cerrar={() => setAbierto(null)}
          abrir={(id) => { if (porId.has(id)) irANodo(id); }}
          cambiarEstado={(e) => cambiarEstado(sel.id, e)}
          cambiarEstadoTodo={(e) => cambiarEstadoTodo(sel.id, e)}
          alCrearConexion={(c) => setConexiones((cs) => [...cs, c])}
          alBorrarConexion={(id) => setConexiones((cs) => cs.filter((c) => c.id !== id))} />
      )}
    </div>
  );
}
