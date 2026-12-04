"use client";
import { useMemo, useState, useTransition } from "react";
import { borrarMovimiento, editarMovimiento } from "@/app/acciones";
import { CATEGORIAS_GASTO, CATEGORIAS_INGRESO } from "@/lib/constantes";
import { leerMonto } from "@/lib/importar";

export type FilaMov = {
  id: string;
  tipo: string;
  concepto: string;
  monto: number;
  fecha: string;
  categoria: string;
  subcategoria: string | null;
  comentario: string | null;
  cuenta_id: string | null;
  destino_id: string | null;
  monto_original: number | null;
};

/** Nombre de cada cuenta, para mostrarla en la tabla. */
export type CuentaTabla = { id: string; nombre: string; moneda: string };

type Campo = "fecha" | "tipo" | "concepto" | "categoria" | "subcategoria" | "comentario" | "cuenta_id" | "monto";
type Filtro = "todo" | "ingreso" | "gasto" | "otros";

const COLUMNAS: { campo: Campo; titulo: string; ancho: string; derecha?: boolean }[] = [
  { campo: "fecha", titulo: "Fecha", ancho: "w-[5.5rem]" },
  { campo: "tipo", titulo: "Tipo", ancho: "w-[6.5rem]" },
  { campo: "concepto", titulo: "Concepto", ancho: "min-w-[12rem]" },
  { campo: "categoria", titulo: "Categoría", ancho: "min-w-[9rem]" },
  { campo: "subcategoria", titulo: "Subcategoría", ancho: "min-w-[8rem]" },
  { campo: "comentario", titulo: "Comentario", ancho: "min-w-[10rem]" },
  { campo: "cuenta_id", titulo: "Cuenta", ancho: "min-w-[7rem]" },
  { campo: "monto", titulo: "Monto", ancho: "w-[8.5rem]", derecha: true },
];
const LETRAS = "ABCDEFGH";

const TIPO = {
  ingreso: { texto: "Ingreso", clase: "bg-menta/15 text-menta" },
  gasto: { texto: "Gasto", clase: "bg-coral/15 text-coral" },
  transferencia: { texto: "Transfer.", clase: "bg-cielo/15 text-cielo" },
  reverso: { texto: "Reverso", clase: "bg-panel-3 text-suave" },
} as Record<string, { texto: string; clase: string }>;

const FILTROS: { valor: Filtro; texto: string }[] = [
  { valor: "todo", texto: "Todo" },
  { valor: "ingreso", texto: "Ingresos" },
  { valor: "gasto", texto: "Gastos" },
  { valor: "otros", texto: "Transfer./Rev." },
];

const pesos = (n: number) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);
const fechaCorta = (f: string) => `${f.slice(8, 10)}/${f.slice(5, 7)}`;

function descargarCSV(filas: FilaMov[], nombre: string, cuenta: (id: string | null) => string) {
  const esc = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const cuerpo = [
    ["Fecha", "Tipo", "Concepto", "Categoría", "Subcategoría", "Comentario", "Cuenta", "Monto"].map(esc).join(";"),
    ...filas.map((f) => [f.fecha, f.tipo, f.concepto, f.categoria, f.subcategoria, f.comentario, cuenta(f.cuenta_id), String(f.monto).replace(".", ",")].map(esc).join(";")),
  ].join("\r\n");
  // BOM + punto y coma: Excel en español lo abre con tildes y columnas bien.
  const url = URL.createObjectURL(new Blob(["﻿" + cuerpo], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${nombre}.csv` });
  a.click();
  URL.revokeObjectURL(url);
}

export function TablaMovimientos({ filas: iniciales, mes, cuentas = [] }: { filas: FilaMov[]; mes: string; cuentas?: CuentaTabla[] }) {
  const nombreCuenta = (id: string | null) => cuentas.find((c) => c.id === id)?.nombre ?? "";
  const [filas, setFilas] = useState(iniciales);
  const [filtro, setFiltro] = useState<Filtro>("todo");
  const [buscar, setBuscar] = useState("");
  const [orden, setOrden] = useState<{ campo: Campo; asc: boolean }>({ campo: "fecha", asc: false });
  const [editando, setEditando] = useState<{ id: string; campo: Campo } | null>(null);
  const [error, setError] = useState("");
  const [, iniciar] = useTransition();

  // Si el servidor trae datos nuevos (p. ej. tras importar), se sincroniza.
  const [previas, setPrevias] = useState(iniciales);
  if (previas !== iniciales) {
    setPrevias(iniciales);
    setFilas(iniciales);
  }

  const visibles = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    return filas
      .filter((f) => filtro === "todo" || (filtro === "otros" ? f.tipo === "transferencia" || f.tipo === "reverso" : f.tipo === filtro))
      .filter((f) => !q || [f.concepto, f.categoria, f.subcategoria, f.comentario, nombreCuenta(f.cuenta_id)].some((x) => x?.toLowerCase().includes(q)))
      .sort((a, b) => {
        const x = orden.campo === "cuenta_id" ? nombreCuenta(a.cuenta_id) : (a[orden.campo] ?? "");
        const y = orden.campo === "cuenta_id" ? nombreCuenta(b.cuenta_id) : (b[orden.campo] ?? "");
        const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "es");
        return orden.asc ? r : -r;
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filas, filtro, buscar, orden, cuentas]);

  const suma = (t: string) => visibles.filter((f) => f.tipo === t).reduce((s, f) => s + f.monto, 0);
  const ingresos = suma("ingreso");
  const gastos = suma("gasto") - suma("reverso");

  function guardar(fila: FilaMov, campo: Campo, valor: string) {
    setEditando(null);
    const actual = String(fila[campo] ?? "");
    if (valor.trim() === actual) return;
    const anterior = filas;
    const nuevo = campo === "monto" ? leerMonto(valor) || fila.monto : valor.trim() || null;
    setFilas((fs) => fs.map((f) => (f.id === fila.id ? { ...f, [campo]: nuevo } : f)));
    setError("");
    iniciar(async () => {
      const r = await editarMovimiento(fila.id, campo, valor);
      if (r.error) {
        setFilas(anterior);
        setError(`${r.error}. No se guardó el cambio.`);
      }
    });
  }

  function borrar(fila: FilaMov) {
    if (!confirm(`¿Borrar «${fila.concepto}» de ${pesos(fila.monto)}?`)) return;
    setFilas((fs) => fs.filter((f) => f.id !== fila.id));
    const fd = new FormData();
    fd.set("id", fila.id);
    iniciar(() => borrarMovimiento(fd));
  }

  function editor(fila: FilaMov, campo: Campo) {
    const comun = {
      autoFocus: true,
      defaultValue: campo === "monto" ? String(fila.monto) : String(fila[campo] ?? ""),
      onBlur: (e: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => guardar(fila, campo, e.currentTarget.value),
      onKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setEditando(null);
      },
      className: "w-full rounded-md border border-oro bg-tinta px-1.5 py-1 text-[13px] text-texto outline-none ring-4 ring-oro/15",
    };
    if (campo === "tipo")
      return <select {...comun}>{Object.entries(TIPO).map(([v, t]) => <option key={v} value={v}>{t.texto}</option>)}</select>;
    if (campo === "cuenta_id")
      return (
        <select {...comun}>
          <option value="">Sin cuenta</option>
          {cuentas.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      );
    if (campo === "categoria")
      return (
        <select {...comun}>
          {!CATEGORIAS_GASTO.includes(fila.categoria) && !CATEGORIAS_INGRESO.includes(fila.categoria) && <option>{fila.categoria}</option>}
          <optgroup label="Gastos">{CATEGORIAS_GASTO.map((c) => <option key={c}>{c}</option>)}</optgroup>
          <optgroup label="Ingresos">{CATEGORIAS_INGRESO.map((c) => <option key={c}>{c}</option>)}</optgroup>
        </select>
      );
    return <input {...comun} type={campo === "fecha" ? "date" : "text"} inputMode={campo === "monto" ? "decimal" : undefined} />;
  }

  function celda(fila: FilaMov, campo: Campo) {
    if (campo === "fecha") return <span className="cifra text-suave">{fechaCorta(fila.fecha)}</span>;
    if (campo === "tipo") {
      const t = TIPO[fila.tipo] ?? TIPO.gasto;
      return <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${t.clase}`}>{t.texto}</span>;
    }
    if (campo === "monto") {
      const color = fila.tipo === "ingreso" ? "text-menta" : fila.tipo === "gasto" ? "text-texto" : "text-suave";
      return (
        <span className={`cifra ${color}`}>
          {fila.tipo === "ingreso" ? "+" : fila.tipo === "gasto" ? "−" : ""}{pesos(fila.monto)}
          {fila.monto_original != null && <span className="ml-1 text-[10px] text-tenue">US${fila.monto_original}</span>}
        </span>
      );
    }
    if (campo === "cuenta_id") {
      const de = nombreCuenta(fila.cuenta_id), a = nombreCuenta(fila.destino_id);
      if (!de) return <span className="text-tenue/50">—</span>;
      return <span className="text-suave">{de}{a && <span className="text-cielo"> → {a}</span>}</span>;
    }
    const v = fila[campo];
    return v ? <span className={campo === "concepto" ? "text-texto" : "text-suave"}>{v}</span> : <span className="text-tenue/50">—</span>;
  }

  return (
    <div className="space-y-3">
      {/* Barra de herramientas */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-full border border-linea bg-panel-2 p-0.5">
          {FILTROS.map((f) => (
            <button key={f.valor} onClick={() => setFiltro(f.valor)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${filtro === f.valor ? "bg-texto text-white" : "text-suave hover:text-texto"}`}>
              {f.texto}
            </button>
          ))}
        </div>
        <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar…" aria-label="Buscar movimientos"
          className="campo h-9 w-auto min-w-0 flex-1 py-1.5" />
        <button onClick={() => descargarCSV(visibles, `movimientos-${mes}`, nombreCuenta)} className="boton-fantasma h-9 py-0 text-xs" title="Descargar para Excel">
          ⬇ Excel
        </button>
      </div>

      {error && <p className="rounded-xl bg-coral/10 px-3 py-2 text-xs text-coral">{error}</p>}

      {/* Hoja */}
      <div className="overflow-hidden rounded-2xl border border-linea-2 bg-panel">
        <div className="max-h-[70vh] overflow-auto [scrollbar-width:thin]">
          <table className="w-full border-collapse text-[13px]">
            <thead className="sticky top-0 z-[3]">
              <tr className="bg-panel-3 text-[10px] text-tenue">
                <th className="sticky left-0 z-[4] w-9 border-b border-r border-linea-2 bg-panel-3" />
                {COLUMNAS.map((c, i) => <th key={c.campo} className="border-b border-r border-linea py-0.5 font-normal">{LETRAS[i]}</th>)}
                <th className="w-8 border-b border-linea-2 bg-panel-3" />
              </tr>
              <tr className="bg-panel-2">
                <th className="sticky left-0 z-[4] border-b border-r border-linea-2 bg-panel-2" />
                {COLUMNAS.map((c) => (
                  <th key={c.campo} className={`border-b border-r border-linea-2 p-0 ${c.ancho}`}>
                    <button onClick={() => setOrden((o) => ({ campo: c.campo, asc: o.campo === c.campo ? !o.asc : c.campo !== "fecha" && c.campo !== "monto" }))}
                      className={`flex w-full items-center gap-1 px-2.5 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] transition hover:text-texto ${c.derecha ? "justify-end" : ""} ${orden.campo === c.campo ? "text-oro" : "text-suave"}`}>
                      {c.titulo}
                      <span className="text-[9px]">{orden.campo === c.campo ? (orden.asc ? "▲" : "▼") : ""}</span>
                    </button>
                  </th>
                ))}
                <th className="border-b border-linea-2 bg-panel-2" />
              </tr>
            </thead>
            <tbody>
              {visibles.length === 0 ? (
                <tr><td colSpan={10} className="px-4 py-10 text-center text-sm text-tenue">No hay movimientos con ese filtro.</td></tr>
              ) : (
                visibles.map((f, i) => (
                  <tr key={f.id} className="group odd:bg-panel-2/50 hover:bg-oro/[0.05]">
                    <td className="cifra sticky left-0 z-[1] border-b border-r border-linea-2 bg-panel px-1.5 text-center text-[10px] text-tenue group-hover:text-oro">{i + 1}</td>
                    {COLUMNAS.map((c) => {
                      const activa = editando?.id === f.id && editando.campo === c.campo;
                      return (
                        <td key={c.campo} onClick={() => !activa && setEditando({ id: f.id, campo: c.campo })}
                          className={`cursor-cell border-b border-r border-linea px-2.5 py-2 align-middle ${c.derecha ? "text-right" : ""} ${activa ? "p-1" : "hover:outline hover:outline-1 hover:-outline-offset-1 hover:outline-oro/40"}`}>
                          {activa ? editor(f, c.campo) : <div className="max-w-[16rem] truncate">{celda(f, c.campo)}</div>}
                        </td>
                      );
                    })}
                    <td className="border-b border-linea text-center">
                      <button onClick={() => borrar(f)} aria-label={`Borrar ${f.concepto}`}
                        className="grid size-7 place-items-center rounded-full text-tenue opacity-40 transition hover:bg-coral/15 hover:text-coral group-hover:opacity-100">×</button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot className="sticky bottom-0 z-[3]">
              <tr className="bg-panel-3 text-xs">
                <td className="sticky left-0 z-[4] border-t border-r border-linea-2 bg-panel-3 px-1.5 text-center text-[10px] text-oro">Σ</td>
                <td colSpan={7} className="border-t border-linea-2 px-2.5 py-2.5">
                  <span className="text-tenue">{visibles.length} filas</span>
                  {ingresos > 0 && <span className="cifra ml-3 text-menta">+{pesos(ingresos)}</span>}
                  {gastos > 0 && <span className="cifra ml-3 text-coral">−{pesos(gastos)}</span>}
                </td>
                <td className={`cifra border-t border-linea-2 px-2.5 py-2.5 text-right font-semibold ${ingresos - gastos < 0 ? "text-coral" : "text-menta"}`}>
                  {pesos(ingresos - gastos)}
                </td>
                <td className="border-t border-linea-2" />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
      <p className="text-[11px] text-tenue">Toca cualquier celda para editarla. Enter guarda, Esc cancela. Toca el título de una columna para ordenar.</p>
    </div>
  );
}
