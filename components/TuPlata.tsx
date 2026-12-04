"use client";
import { useState, useTransition } from "react";
import { cuadrarCuenta } from "@/app/acciones";
import { enPesos, ICONO_CUENTA, type Cuenta, type Trm } from "@/lib/cuentas";

const pesos = (n: number) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);
const dolares = (n: number) => `US$${new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 }).format(n)}`;
/** Cifra corta para debajo de un círculo: $1,01 M · $787 mil. */
const corto = (n: number, usd = false) => {
  const a = Math.abs(n);
  const s = a >= 1e6 ? `${(a / 1e6).toLocaleString("es-CO", { maximumFractionDigits: 2 })} M` : a >= 1e4 ? `${Math.round(a / 1e3)} mil` : a.toLocaleString("es-CO", { maximumFractionDigits: 2 });
  return `${n < 0 ? "−" : ""}${usd ? "US$" : "$"}${s}`;
};

/**
 * Cuánta plata hay hoy: el total grande arriba y cada cuenta como un círculo
 * con su saldo debajo. Tocar una cuenta abre el detalle y el botón «Cuadrar».
 */
export function TuPlata({ cuentas, trm }: { cuentas: Cuenta[]; trm: Trm | null }) {
  const [elegida, setElegida] = useState<string | null>(null);
  const total = cuentas.reduce((s, c) => s + enPesos(c, trm?.valor ?? null), 0);
  const faltaTrm = !trm && cuentas.some((c) => c.moneda === "USD");
  const cuenta = cuentas.find((c) => c.id === elegida) ?? null;

  if (!cuentas.length) return null;
  return (
    <section className="tarjeta">
      <p className="text-sm font-medium text-suave">Tu plata hoy</p>
      <p className={`cifra mt-1 text-[2.4rem] leading-none ${total < 0 ? "text-coral" : "text-texto"}`}>{pesos(total)}</p>
      {trm && <p className="mt-1.5 text-xs text-tenue">Dólar a {pesos(trm.valor)} · {trm.fuente}</p>}
      {faltaTrm && <p className="mt-1.5 text-xs text-coral">No pude consultar el dólar: el total no incluye las cuentas en US$.</p>}

      <div className="mt-6 flex items-baseline justify-between">
        <h3 className="text-[15px] font-semibold text-texto">Cuentas</h3>
        <span className="text-xs text-tenue">Toca una para cuadrarla</span>
      </div>
      <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {cuentas.map((c) => {
          const usd = c.moneda === "USD";
          const tarjeta = c.tipo === "tarjeta";
          const activa = elegida === c.id;
          return (
            <li key={c.id}>
              <button type="button" onClick={() => setElegida(activa ? null : c.id)} aria-expanded={activa}
                className={`flex w-full flex-col items-center gap-1.5 rounded-2xl px-1 py-2.5 transition active:scale-95 ${activa ? "bg-panel-2" : "hover:bg-panel-2/60"}`}>
                <span className={`grid size-14 place-items-center rounded-full text-2xl ring-2 ring-offset-2 ring-offset-panel transition ${
                  activa ? "bg-texto ring-texto" : tarjeta && c.saldo < 0 ? "bg-coral/10 ring-coral/30" : "bg-panel-2 ring-linea"}`}>
                  <span aria-hidden>{ICONO_CUENTA[c.tipo]}</span>
                </span>
                <span className="w-full truncate text-center text-xs text-suave">{c.nombre}</span>
                <span className={`cifra -mt-1 w-full truncate text-center text-[13px] ${c.saldo < 0 ? "text-coral" : tarjeta ? "text-menta" : "text-texto"}`}>
                  {tarjeta && c.saldo === 0 ? "Sin deuda" : corto(c.saldo, usd)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {cuenta && <DetalleCuenta key={cuenta.id} cuenta={cuenta} trm={trm} />}
    </section>
  );
}

function DetalleCuenta({ cuenta: c, trm }: { cuenta: Cuenta; trm: Trm | null }) {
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
      setValor("");
    });
  }

  return (
    <div className="mt-3 rounded-2xl bg-panel-2 p-4" style={{ animation: "subir .2s ease-out both" }}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold text-texto">{ICONO_CUENTA[c.tipo]} {c.nombre}</p>
        <p className={`cifra text-lg ${c.saldo < 0 ? "text-coral" : "text-texto"}`}>
          {tarjeta ? (c.saldo < 0 ? `Debes ${pesos(-c.saldo)}` : c.saldo > 0 ? `A favor ${pesos(c.saldo)}` : "Sin deuda") : fmt(c.saldo)}
        </p>
      </div>
      {usd && trm && <p className="cifra text-right text-xs text-tenue">≈ {pesos(c.saldo * trm.valor)}</p>}
      <form onSubmit={cuadrar} className="mt-3 space-y-2">
        <label className="block text-xs text-suave">
          {tarjeta ? "¿Cuánto debes hoy según la app de " : "¿Cuánto dice hoy la app de "}{c.nombre}?{usd ? " (en dólares)" : ""}
          <input value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" placeholder={tarjeta ? "0 si no debes nada" : "0"}
            className="campo cifra mt-1" aria-label={`Saldo real de ${c.nombre}`} />
        </label>
        <button disabled={enviando || !valor.trim()} className="boton w-full py-3">{enviando ? "Guardando…" : "Cuadrar con el saldo real"}</button>
      </form>
      {nota.error && <p className="mt-2 text-xs text-coral">{nota.error}</p>}
      {nota.ok && <p className="mt-2 text-xs text-menta">{nota.ok}</p>}
    </div>
  );
}
