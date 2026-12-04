"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { borrarConexion, buscarNodos, crearConexion, detalleNodo, guardarNotasNodo, guardarRecursosNodo } from "@/app/acciones";
import { FUERZA, promptNodo, type Conexion, type Estado, type Fuerza, type Nodo, type Recurso } from "@/lib/universo";
import type { NodoVista } from "./ArbolVista";

export type ArbolInfo = { titulo: string; icono: string | null };

const ESTADOS: { valor: Estado; texto: string; clase: string }[] = [
  { valor: "aprendiendo", texto: "Aprendiendo", clase: "bg-oro text-white" },
  { valor: "hecho", texto: "Lo domino", clase: "bg-menta text-white" },
  { valor: "saltado", texto: "Saltar", clase: "bg-tenue text-white" },
];
const COLOR_CHIP: Record<Estado, string> = { pendiente: "bg-[#fff0b3]", aprendiendo: "bg-[#ffc8a8]", hecho: "bg-[#b9ecd0]", saltado: "bg-panel-2" };

type Encontrado = { id: string; titulo: string; tipo: string; arbol_id: string | null; arbol: string | null };

export function PanelNodo({ nodo, arbol, arboles, ruta, padre, hijos, resumen, conexiones, cerrar, abrir, cambiarEstado, cambiarEstadoTodo, alCrearConexion, alBorrarConexion }: {
  nodo: NodoVista;
  arbol: Nodo;
  arboles: Record<string, ArbolInfo>;
  ruta: string[];
  padre: NodoVista | null;
  hijos: NodoVista[];
  resumen: { total: number; hechos: number; aprendiendo: number } | null;
  conexiones: Conexion[];
  cerrar: () => void;
  abrir: (id: string) => void;
  cambiarEstado: (e: Estado) => void;
  cambiarEstadoTodo: (e: Estado) => void;
  alCrearConexion: (c: Conexion) => void;
  alBorrarConexion: (id: string) => void;
}) {
  const router = useRouter();
  const real = !nodo.bloque;
  const esRaiz = nodo.tipo === "arbol";
  const [detalle, setDetalle] = useState<{ descripcion: string | null; notas: string | null; recursos: Recurso[]; fuente: string | null } | null>(
    esRaiz ? { descripcion: arbol.descripcion, notas: arbol.notas, recursos: arbol.recursos ?? [], fuente: arbol.fuente } : null,
  );
  const [notas, setNotas] = useState(esRaiz ? arbol.notas ?? "" : "");
  const [guardando, setGuardando] = useState<"" | "guardando" | "ok">("");
  const [recursos, setRecursos] = useState<Recurso[]>(esRaiz ? arbol.recursos ?? [] : []);
  const [nuevo, setNuevo] = useState({ titulo: "", url: "" });
  const [copiado, setCopiado] = useState<string | null>(null);

  // Lo pesado se trae al abrir.
  useEffect(() => {
    if (!real || esRaiz) return;
    let vivo = true;
    detalleNodo(nodo.id).then((d) => {
      if (!vivo || !d) return;
      setDetalle({ descripcion: d.descripcion, notas: d.notas, recursos: (d.recursos as Recurso[]) ?? [], fuente: d.fuente });
      setNotas(d.notas ?? "");
      setRecursos((d.recursos as Recurso[]) ?? []);
    });
    return () => { vivo = false; };
  }, [nodo.id, real, esRaiz]);

  async function copiar(tipo: "explicar" | "ensenar" | "quiz") {
    const texto = promptNodo(tipo, { titulo: nodo.titulo, descripcion: detalle?.descripcion ?? null }, ruta);
    try { await navigator.clipboard.writeText(texto); } catch { /* sin permiso de portapapeles */ }
    setCopiado(tipo);
    setTimeout(() => setCopiado(null), 2200);
    if (real && nodo.estado === "pendiente" && (nodo.tipo === "tema" || nodo.tipo === "reto")) cambiarEstado("aprendiendo");
  }

  async function guardarNotas() {
    if ((detalle?.notas ?? "") === notas) return;
    setGuardando("guardando");
    const r = await guardarNotasNodo(nodo.id, notas);
    if (!r.error) {
      setDetalle((d) => (d ? { ...d, notas } : d));
      setGuardando("ok");
      setTimeout(() => setGuardando(""), 1500);
    }
  }

  async function guardarRecursos(lista: Recurso[]) {
    setRecursos(lista);
    const r = await guardarRecursosNodo(nodo.id, lista);
    if (r.ok && r.recursos) setRecursos(r.recursos);
  }

  function irA(otroId: string, otroArbol: string | null) {
    if (otroArbol === arbol.id) abrir(otroId);
    else if (otroArbol) router.push(`/estudio/arbol/${otroArbol}?n=${otroId}`);
  }

  const tieneAdentro = hijos.length > 0;

  return (
    <>
      <div className="fixed inset-0 z-40 bg-texto/15" onClick={cerrar} />
      <aside role="dialog" aria-label={nodo.titulo}
        className="fixed inset-x-0 bottom-0 z-50 max-h-[88vh] overflow-y-auto rounded-t-[1.75rem] bg-panel p-5 shadow-[0_-20px_60px_-20px_rgb(17_19_24/0.4)] sm:inset-y-3 sm:left-auto sm:right-3 sm:max-h-none sm:w-[460px] sm:rounded-[1.75rem] sm:p-6"
        style={{ animation: "subir .25s cubic-bezier(.2,.7,.2,1) both" }}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {real && !esRaiz && ESTADOS.map((e) => (
              <button key={e.valor} type="button" onClick={() => cambiarEstado(e.valor)}
                className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${nodo.estado === e.valor ? `${e.clase} border-transparent` : "border-linea-2 text-suave hover:text-texto"}`}>
                {nodo.estado === e.valor && "✓ "}{e.texto}
              </button>
            ))}
          </div>
          <button type="button" onClick={cerrar} className="grid size-8 shrink-0 place-items-center rounded-full bg-panel-2 text-suave hover:text-texto" aria-label="Cerrar">✕</button>
        </div>

        <p className="mt-4 text-[11px] text-tenue">{ruta.join(" › ")}</p>
        {padre && padre.id !== arbol.id && (
          <button type="button" onClick={() => abrir(padre.id)} className="text-xs font-medium text-tenue hover:text-oro">← {padre.titulo}</button>
        )}
        <h2 className="display mt-1 text-[1.7rem] leading-tight text-texto">{nodo.codigo && <span className="mr-2 font-mono text-base text-tenue">{nodo.codigo}</span>}{nodo.titulo}</h2>
        {real ? (
          detalle ? (detalle.descripcion && <p className="mt-3 text-[15px] leading-relaxed text-suave">{detalle.descripcion}</p>)
            : <p className="mt-3 h-4 w-3/4 animate-pulse rounded bg-panel-2" />
        ) : (
          <p className="mt-3 text-sm text-suave">Bloque de {nodo.bloque!.hijos.length} temas seguidos ({nodo.bloque!.desde}–{nodo.bloque!.hasta}). Cuando organicemos esta materia en ramas, estos bloques se reemplazan por secciones con nombre.</p>
        )}

        {resumen && resumen.total > 0 && tieneAdentro && (
          <div className="mt-4 rounded-2xl bg-panel-2 p-3">
            <div className="flex justify-between text-xs"><span className="font-semibold text-texto">Dentro de esta rama</span><span className="cifra text-suave">{resumen.hechos}/{resumen.total} dominados</span></div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-panel-3"><div className="h-full bg-menta" style={{ width: `${(resumen.hechos / resumen.total) * 100}%` }} /></div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              <button type="button" onClick={() => cambiarEstadoTodo("hecho")} className="rounded-full bg-menta px-3 py-1.5 text-xs font-semibold text-white">Marcar todo como dominado</button>
              <button type="button" onClick={() => cambiarEstadoTodo("pendiente")} className="rounded-full border border-linea-2 px-3 py-1.5 text-xs font-semibold text-suave hover:text-texto">Volver todo a pendiente</button>
            </div>
          </div>
        )}

        {/* Aprende con IA */}
        {!esRaiz && (
          <section className="mt-5 rounded-2xl border border-linea-2 p-4">
            <p className="text-sm font-semibold text-cielo">✨ Aprende con IA</p>
            <p className="mt-1 text-xs text-tenue">Copia el prompt y pégalo en ChatGPT, Gemini o Claude.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {([["explicar", "💡 Explicación rápida", "bg-cielo text-white"], ["ensenar", "🧑‍🏫 Enséñame", "bg-panel-2 text-texto"], ["quiz", "🎯 Ponme a prueba", "bg-panel-2 text-texto"]] as const).map(([t, texto, clase]) => (
                <button key={t} type="button" onClick={() => copiar(t)}
                  className={`rounded-xl px-3 py-2 text-xs font-semibold transition active:scale-95 ${copiado === t ? "bg-menta text-white" : clase}`}>
                  {copiado === t ? "✓ Copiado" : texto}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Conexiones */}
        {real && <Conexiones nodo={nodo} arbol={arbol} arboles={arboles} conexiones={conexiones} irA={irA} alCrear={alCrearConexion} alBorrar={alBorrarConexion} />}

        {/* Lo que cuelga */}
        {tieneAdentro && (
          <section className="mt-5">
            <p className="etiqueta">{esRaiz ? "Ramas de este árbol" : "Lo que cuelga de aquí"} · {hijos.length}</p>
            <ul className="max-h-72 space-y-0.5 overflow-y-auto">
              {hijos.map((h) => (
                <li key={h.id}>
                  <button type="button" onClick={() => abrir(h.id)} className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left text-sm hover:bg-panel-2">
                    <span className={`size-3 shrink-0 rounded-sm border-2 border-texto ${h.bloque ? "border-dashed bg-panel" : COLOR_CHIP[h.estado]}`} />
                    <span className={`flex-1 ${h.estado === "hecho" ? "text-tenue line-through" : "text-texto"}`}>{h.titulo}</span>
                    <span className="text-tenue">›</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Recursos y notas */}
        {real && (
          <>
            <section className="mt-5">
              <p className="etiqueta">Recursos</p>
              {recursos.length > 0 && (
                <ul className="mb-2 space-y-1">
                  {recursos.map((r, i) => (
                    <li key={i} className="group flex items-center gap-2 text-sm">
                      <span>🔗</span>
                      <a href={r.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-texto underline decoration-linea-2 underline-offset-4 hover:text-oro">{r.titulo}</a>
                      <button type="button" onClick={() => guardarRecursos(recursos.filter((_, k) => k !== i))} className="text-xs text-tenue opacity-0 hover:text-coral group-hover:opacity-100" aria-label={`Quitar ${r.titulo}`}>✕</button>
                    </li>
                  ))}
                </ul>
              )}
              <form className="flex gap-1.5" onSubmit={(e) => {
                e.preventDefault();
                if (!/^https?:\/\//i.test(nuevo.url.trim())) return;
                guardarRecursos([...recursos, { titulo: nuevo.titulo.trim() || nuevo.url.trim(), url: nuevo.url.trim() }]);
                setNuevo({ titulo: "", url: "" });
              }}>
                <input value={nuevo.titulo} onChange={(e) => setNuevo({ ...nuevo, titulo: e.target.value })} placeholder="Video, curso, libro…" className="campo py-2 text-xs" aria-label="Nombre del recurso" />
                <input value={nuevo.url} onChange={(e) => setNuevo({ ...nuevo, url: e.target.value })} placeholder="https://…" className="campo py-2 text-xs" aria-label="Enlace del recurso" />
                <button className="boton shrink-0 px-3 py-2 text-xs">＋</button>
              </form>
            </section>
            <section className="mt-5">
              <p className="etiqueta flex justify-between"><span>Mis notas</span><span className="normal-case">{guardando === "guardando" ? "Guardando…" : guardando === "ok" ? "✓ Guardado" : ""}</span></p>
              <textarea value={notas} onChange={(e) => setNotas(e.target.value)} onBlur={guardarNotas} rows={4}
                placeholder="Lo que entendí, dudas, el resumen que me dio la IA…" className="campo text-sm" />
            </section>
          </>
        )}
      </aside>
    </>
  );
}

/* ---------------- Conexiones de un nodo ---------------- */
function Conexiones({ nodo, arbol, arboles, conexiones, irA, alCrear, alBorrar }: {
  nodo: NodoVista; arbol: Nodo; arboles: Record<string, ArbolInfo>; conexiones: Conexion[];
  irA: (id: string, arbolId: string | null) => void; alCrear: (c: Conexion) => void; alBorrar: (id: string) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [q, setQ] = useState("");
  const [encontrados, setEncontrados] = useState<Encontrado[]>([]);
  const [elegido, setElegido] = useState<Encontrado | null>(null);
  const [tipo, setTipo] = useState<"relacion" | "requisito_de" | "necesita">("relacion");
  const [fuerza, setFuerza] = useState<Fuerza>("alto");
  const [nota, setNota] = useState("");
  const [error, setError] = useState("");
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  function buscar(texto: string) {
    setQ(texto);
    setElegido(null);
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(async () => {
      const r = await buscarNodos(texto);
      setEncontrados(r.filter((x) => x.id !== nodo.id) as Encontrado[]);
    }, 280);
  }

  async function guardar() {
    if (!elegido) return;
    setError("");
    const [desde, hacia, t] = tipo === "relacion" ? [nodo.id, elegido.id, "relacion"] : tipo === "requisito_de" ? [nodo.id, elegido.id, "prerequisito"] : [elegido.id, nodo.id, "prerequisito"];
    const r = await crearConexion(desde, hacia, t, t === "relacion" ? fuerza : null, nota);
    if (r.error) return setError(r.error);
    if (r.conexion) alCrear(r.conexion as Conexion);
    setAbierto(false); setQ(""); setEncontrados([]); setElegido(null); setNota("");
  }

  return (
    <section className="mt-5">
      <p className="etiqueta flex items-center justify-between">
        <span>Conexiones · {conexiones.length}</span>
        <button type="button" onClick={() => setAbierto((v) => !v)} className="normal-case tracking-normal text-oro hover:underline">{abierto ? "Cancelar" : "＋ Conectar"}</button>
      </p>
      {conexiones.length === 0 && !abierto && <p className="text-xs text-tenue">Aún no está conectado con otros temas. Conéctalo con algo de otra materia o rama.</p>}
      <ul className="space-y-1">
        {conexiones.map((c) => {
          const salgo = c.desde_id === nodo.id;
          const otro = salgo ? { id: c.hacia_id, titulo: c.hacia_titulo, arbol: c.hacia_arbol_id } : { id: c.desde_id, titulo: c.desde_titulo, arbol: c.desde_arbol_id };
          const etiqueta = c.tipo === "prerequisito" ? (salgo ? "Es requisito de" : "Necesita") : "Se relaciona con";
          const fuera = otro.arbol && otro.arbol !== arbol.id ? arboles[otro.arbol] : null;
          return (
            <li key={c.id} className="group rounded-xl border border-linea px-3 py-2">
              <div className="flex items-start gap-2">
                <span className="mt-1.5 size-2 shrink-0 rounded-full" style={{ background: c.tipo === "prerequisito" ? "#959aa5" : FUERZA[c.fuerza ?? "medio"].color }} />
                <button type="button" onClick={() => irA(otro.id, otro.arbol)} className="min-w-0 flex-1 text-left">
                  <span className="block text-[11px] text-tenue">{etiqueta}{c.tipo === "relacion" && c.fuerza ? ` · ${FUERZA[c.fuerza].texto}` : ""}{fuera ? ` · en ${fuera.icono ?? ""} ${fuera.titulo}` : ""}</span>
                  <span className="block text-sm text-texto hover:text-oro">{otro.titulo} {fuera ? "↗" : ""}</span>
                  {c.nota && <span className="mt-0.5 block text-xs text-suave">{c.nota}</span>}
                </button>
                <button type="button" onClick={async () => { const r = await borrarConexion(c.id); if (!r.error) alBorrar(c.id); }}
                  className="text-xs text-tenue opacity-0 hover:text-coral group-hover:opacity-100" aria-label="Quitar conexión">✕</button>
              </div>
            </li>
          );
        })}
      </ul>

      {abierto && (
        <div className="mt-2 space-y-2 rounded-2xl bg-panel-2 p-3">
          <input value={q} onChange={(e) => buscar(e.target.value)} autoFocus placeholder="Busca un tema de cualquier materia…" className="campo text-sm" aria-label="Buscar tema para conectar" />
          {!elegido && encontrados.length > 0 && (
            <ul className="max-h-48 overflow-y-auto rounded-xl bg-panel">
              {encontrados.map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={() => setElegido(e)} className="block w-full px-3 py-2 text-left text-sm hover:bg-panel-2">
                    <span className="text-texto">{e.titulo}</span>
                    {e.arbol && <span className="block text-[11px] text-tenue">{e.arbol}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          {elegido && (
            <>
              <p className="text-sm text-texto">Con: <b>{elegido.titulo}</b> <span className="text-xs text-tenue">{elegido.arbol}</span></p>
              <div className="flex flex-wrap gap-1.5">
                {([["relacion", "Se relaciona con"], ["requisito_de", "Es requisito de"], ["necesita", "Lo necesita antes"]] as const).map(([v, t]) => (
                  <button key={v} type="button" onClick={() => setTipo(v)} className={`rounded-full px-3 py-1.5 text-xs font-semibold ${tipo === v ? "bg-texto text-white" : "bg-panel text-suave"}`}>{t}</button>
                ))}
              </div>
              {tipo === "relacion" && (
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(FUERZA) as Fuerza[]).map((f) => (
                    <button key={f} type="button" onClick={() => setFuerza(f)} className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${fuerza === f ? "bg-texto text-white" : "bg-panel text-suave"}`}>
                      <span className="size-2 rounded-full" style={{ background: FUERZA[f].color }} />{FUERZA[f].texto}
                    </button>
                  ))}
                </div>
              )}
              <input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="¿Por qué se conectan? (opcional)" className="campo text-sm" aria-label="Nota de la conexión" />
              {error && <p className="text-xs text-coral">{error}</p>}
              <button type="button" onClick={guardar} className="boton w-full">Guardar conexión</button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
