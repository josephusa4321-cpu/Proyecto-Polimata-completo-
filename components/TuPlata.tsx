"use client";
import { useState, useTransition } from "react";
import { cuadrarCuenta } from "@/app/acciones";
import { enPesos, ICONO_CUENTA, type Cuenta, type Trm } from "@/lib/cuentas";

const pesos = (n: number) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);
const dolares = (n: number) => `US$${new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(n)}`;

/** Cuánta plata hay hoy en cada cuenta y en total, con el botón «Cuadrar». */
export function TuPlata({ cuentas, trm, compacta = false }: { cuentas: Cuenta[]; trm: Trm | null; compacta?: boolean }) {
  const total = cuentas.reduce((s, c) => s + enPesos(c, trm?.valor ?? null), 0);
  const faltaTrm = !trm && cuentas.some((c) => c.moneda === "USD");

  if (!cuentas.length) return null;
  return (
    <section className="tarjeta">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-suave">Tu plata hoy</p>
          <p className={`cifra mt-1 text-[2.2rem] leading-none ${total < 0 ? "text-coral" : "text-texto"}`}>{pesos(total)}</p>
        </div>
        {trm && <p className="text-xs text-tenue">Dólar: {pesos(trm.valor)} · {trm.fuente}</p>}
        {faltaTrm && <p className="text-xs text-coral">No pude consultar el dólar: el total no incluye las cuentas en US$.</p>}
      </div>
      <ul className={`mt-4 grid gap-2 ${compacta ? "" : "sm:grid-cols-3"}`}>
        {cuentas.map((c) => <FilaCuenta key={c.id} cuenta={c} trm={trm} />)}
      </ul>
    </section>
  );
}

function FilaCuenta({ cuenta: c, trm }: { cuenta: Cuenta; trm: Trm | null }) {
  const [abierta, setAbierta] = useState(false);
  const [valor, setValor] = useState("");
  const [nota, setNota] = useState<{ error?: string; ok?: string }>({});
  const [enviando, iniciar] = useTransition();
  const usd = c.moneda === "USD";
  const tarjeta = c.tipo === "tarjeta";
  const fmt = usd ? dolares : pesos;

  function cuadrar(e: React.FormEvent) {
    e.preventDefault();
    // En la tarjeta escribes lo que debes; se guarda como saldo negativo.
    const texto = tarjeta && valor.trim() && !valor.trim().startsWith("-") ? `-${valor}` : valor;
    iniciar(async () => {
      const r = await cuadrarCuenta(c.id, texto);
      if (r.error) return setNota({ error: r.error });
      const d = r.diferencia ?? 0;
      setNota({
        ok: d === 0 ? "✓ Cuadra exacto." : d > 0 ? `✓ Ajustado: había ${fmt(d)} más de lo registrado.` : `✓ Ajustado: faltaban ${fmt(-d)} por registrar (gastos que no anotaste).`,
      });
      setAbierta(false);
      setValor("");
    });
  }

  return (
    <li className="rounded-2xl bg-panel-2 p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-texto">{ICONO_CUENTA[c.tipo]} {c.nombre}</p>
          {tarjeta ? (
            <p className={`cifra mt-1 text-lg leading-none ${c.saldo < 0 ? "text-coral" : "text-menta"}`}>
              {c.saldo < 0 ? `Debes ${pesos(-c.saldo)}` : c.saldo > 0 ? `A favor ${pesos(c.saldo)}` : "Sin deuda"}
            </p>
          ) : (
            <p className={`cifra mt-1 text-lg leading-none ${c.saldo < 0 ? "text-coral" : "text-texto"}`}>{fmt(c.saldo)}</p>
          )}
          {usd && trm && <p className="cifra mt-1 text-xs text-tenue">≈ {pesos(c.saldo * trm.valor)}</p>}
        </div>
        <button type="button" onClick={() => { setAbierta((a) => !a); setNota({}); }} className="shrink-0 rounded-full px-2 py-1 text-xs font-medium text-tenue hover:bg-panel-3 hover:text-texto">
          {abierta ? "Cancelar" : "Cuadrar"}
        </button>
      </div>
      {abierta && (
        <form onSubmit={cuadrar} className="mt-2 space-y-1.5">
          <label className="block text-xs text-suave">
            {tarjeta ? "¿Cuánto debes hoy según la app de " : "¿Cuánto dice hoy la app de "}{c.nombre}?{usd ? " (en dólares)" : ""}
            <input value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" autoFocus placeholder={tarjeta ? "0 si no debes nada" : "0"}
              className="campo cifra mt-1" aria-label={`Saldo real de ${c.nombre}`} />
          </label>
          <button disabled={enviando} className="boton w-full py-2 text-sm">{enviando ? "Guardando…" : "Guardar saldo real"}</button>
        </form>
      )}
      {nota.error && <p className="mt-1.5 text-xs text-coral">{nota.error}</p>}
      {nota.ok && <p className="mt-1.5 text-xs text-menta">{nota.ok}</p>}
    </li>
  );
}
