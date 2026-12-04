"use client";
import { useState } from "react";
import { crearMovimiento } from "@/app/acciones";
import { CATEGORIAS_GASTO, CATEGORIAS_INGRESO } from "@/lib/constantes";
import { ICONO_CUENTA, type CuentaCorta } from "@/lib/cuentas";

const TIPOS = [
  { valor: "gasto", texto: "Gasto", clase: "bg-coral text-tinta" },
  { valor: "ingreso", texto: "Ingreso", clase: "bg-menta text-tinta" },
  { valor: "transferencia", texto: "Transfer.", clase: "bg-cielo text-tinta" },
  { valor: "reverso", texto: "Reverso", clase: "bg-panel-3 text-texto" },
];

/**
 * Registrar un movimiento. Recuerda el tipo y la cuenta entre uno y otro.
 * `hoy` llega del servidor para no depender del reloj del celular.
 */
export function FormMovimiento({ completo = false, cuentas = [], cuentaInicial, hoy }: {
  completo?: boolean; cuentas?: CuentaCorta[]; cuentaInicial?: string | null; hoy: string;
}) {
  const [tipo, setTipo] = useState("gasto");
  const [cuenta, setCuenta] = useState(cuentaInicial && cuentas.some((c) => c.id === cuentaInicial) ? cuentaInicial : (cuentas[0]?.id ?? ""));
  const [destino, setDestino] = useState("");
  const [aviso, setAviso] = useState<{ error?: string; ok?: string }>({});

  const origen = cuentas.find((c) => c.id === cuenta);
  const esTransfer = tipo === "transferencia";
  const otras = cuentas.filter((c) => c.id !== cuenta);
  const dest = esTransfer ? cuentas.find((c) => c.id === destino) : undefined;
  const moneda = origen?.moneda ?? "COP";
  const cambioMoneda = !!dest && !!origen && dest.moneda !== origen.moneda;

  async function guardar(fd: FormData) {
    setAviso({});
    const r = await crearMovimiento(fd);
    setAviso(r);
    if (r.ok) setTimeout(() => setAviso({}), 2500);
  }

  return (
    <form action={guardar} className="space-y-3">
      <input type="hidden" name="tipo" value={tipo} />
      <div role="radiogroup" aria-label="Tipo" className="grid grid-cols-4 gap-1 rounded-full border border-linea bg-panel-2 p-1">
        {TIPOS.map((t) => (
          <button key={t.valor} type="button" role="radio" aria-checked={tipo === t.valor} onClick={() => setTipo(t.valor)}
            className={`rounded-full py-1.5 text-center text-xs font-semibold transition ${tipo === t.valor ? t.clase : "text-suave"}`}>
            {t.texto}
          </button>
        ))}
      </div>

      {cuentas.length > 0 && (
        <div className={esTransfer ? "grid grid-cols-2 gap-2" : ""}>
          <label className="block">
            <span className="mb-1 block text-xs text-tenue">{esTransfer ? "Sale de" : tipo === "gasto" ? "Pagaste con" : "Entró a"}</span>
            <select name="cuenta" value={cuenta} onChange={(e) => setCuenta(e.target.value)} className="campo" aria-label="Cuenta">
              {cuentas.map((c) => <option key={c.id} value={c.id}>{ICONO_CUENTA[c.tipo]} {c.nombre}{c.moneda === "USD" ? " (US$)" : ""}</option>)}
              <option value="">Sin cuenta</option>
            </select>
          </label>
          {esTransfer && (
            <label className="block">
              <span className="mb-1 block text-xs text-tenue">Va a</span>
              <select name="destino" value={destino} onChange={(e) => setDestino(e.target.value)} className="campo" aria-label="Cuenta de destino">
                <option value="">Otra persona</option>
                {otras.map((c) => <option key={c.id} value={c.id}>{ICONO_CUENTA[c.tipo]} {c.nombre}{c.moneda === "USD" ? " (US$)" : ""}</option>)}
              </select>
            </label>
          )}
        </div>
      )}

      <label className="flex items-baseline gap-2 rounded-2xl border border-linea bg-panel-2 px-4 py-3 focus-within:border-oro/60">
        <span className="cifra text-2xl text-tenue">{moneda === "USD" ? "US$" : "$"}</span>
        <input name="monto" inputMode="decimal" required placeholder="0" aria-label={`Monto en ${moneda}`}
          className="cifra w-full bg-transparent text-3xl font-medium text-texto outline-none placeholder:text-tenue" />
        <span className="text-xs text-tenue">{moneda}</span>
      </label>
      {cambioMoneda && (
        <label className="block">
          <span className="mb-1 block text-xs text-tenue">¿Cuánto llegó a {dest!.nombre}? ({dest!.moneda}) · si lo dejas vacío uso el dólar de hoy</span>
          <input name="recibido" inputMode="decimal" placeholder="0" className="campo cifra" aria-label={`Monto recibido en ${dest!.moneda}`} />
        </label>
      )}
      {moneda === "USD" && !cambioMoneda && (
        <p className="text-xs text-tenue">Se guarda en dólares en {origen!.nombre} y en pesos (al dólar de hoy) para tus informes.</p>
      )}
      {esTransfer && dest && <p className="text-xs text-tenue">Entre tus cuentas: no cuenta como gasto.</p>}

      <input name="concepto" required placeholder={esTransfer && dest ? `ej. Pago ${dest.nombre}` : "¿En qué? (ej. Almuerzo)"} className="campo" aria-label="Concepto" />
      <div className="grid grid-cols-2 gap-2">
        <select name="categoria" className="campo" aria-label="Categoría" defaultValue="Alimentación">
          <optgroup label="Gastos">{CATEGORIAS_GASTO.map((c) => <option key={c}>{c}</option>)}</optgroup>
          <optgroup label="Ingresos">{CATEGORIAS_INGRESO.map((c) => <option key={c}>{c}</option>)}</optgroup>
        </select>
        <input name="fecha" type="date" defaultValue={hoy} className="campo" aria-label="Fecha" />
      </div>
      {completo && (
        <div className="grid grid-cols-2 gap-2">
          <input name="subcategoria" placeholder="Subcategoría" className="campo" aria-label="Subcategoría" />
          <input name="comentario" placeholder="Comentario" className="campo" aria-label="Comentario" />
        </div>
      )}
      {aviso.error && <p className="text-sm text-coral">{aviso.error}</p>}
      <button className="boton w-full py-3">{aviso.ok ?? "Guardar movimiento"}</button>
    </form>
  );
}
