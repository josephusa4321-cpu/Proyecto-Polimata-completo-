import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { hoy, nombreMes, pesos } from "@/lib/fechas";
import { informesPorMes } from "@/lib/informes";
import { Barras, Titulo } from "@/components/ui";
import { guardarPresupuesto } from "@/app/acciones";

const COLOR = { verde: "bg-marca-claro text-marca", amarillo: "bg-amber-100 text-amber-800", rojo: "bg-red-100 text-red-700", gris: "bg-zinc-100 text-zinc-500" };

export default async function Informes() {
  const { supabase } = await requireUser();
  const [movs, pres] = await Promise.all([
    supabase.from("movimientos").select("tipo, monto, fecha, categoria"),
    supabase.from("presupuestos").select("mes, monto"),
  ]);
  const presupuestos = Object.fromEntries((pres.data ?? []).map((p) => [p.mes, Number(p.monto)]));
  const meses = informesPorMes(
    (movs.data ?? []).map((m) => ({ ...m, monto: Number(m.monto) })),
    presupuestos,
  );
  const actual = hoy().slice(0, 7);

  return (
    <main className="space-y-5">
      <Titulo accion={<Link href="/finanzas" className="text-sm text-marca">← Finanzas</Link>}>Informes</Titulo>

      {meses.map((m) => (
        <section key={m.mes} className="tarjeta space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold">{nombreMes(m.mes)}</h2>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${COLOR[m.semaforo.color]}`}>{m.semaforo.texto}</span>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <div><dt className="text-xs text-zinc-500">Ingresos</dt><dd className="font-semibold tabular-nums">{pesos(m.ingresos)}</dd></div>
            <div><dt className="text-xs text-zinc-500">Gastos</dt><dd className="font-semibold tabular-nums">{pesos(m.gastos)}</dd></div>
            <div><dt className="text-xs text-zinc-500">Balance</dt><dd className={`font-semibold tabular-nums ${m.balance < 0 ? "text-red-600" : "text-marca"}`}>{pesos(m.balance)}</dd></div>
            <div><dt className="text-xs text-zinc-500">Ahorro</dt><dd className="font-semibold tabular-nums">{m.ahorro === null ? "—" : `${m.ahorro} %`}</dd></div>
            <div><dt className="text-xs text-zinc-500">Gasto por día</dt><dd className="font-semibold tabular-nums">{pesos(m.gastoDiario)}</dd></div>
            {m.transferencias > 0 && <div><dt className="text-xs text-zinc-500">Transferencias por aclarar</dt><dd className="font-semibold tabular-nums">{pesos(m.transferencias)}</dd></div>}
            {m.presupuesto !== null && (
              <div><dt className="text-xs text-zinc-500">Presupuesto usado</dt><dd className={`font-semibold tabular-nums ${(m.presupuestoUsado ?? 0) > 100 ? "text-red-600" : ""}`}>{m.presupuestoUsado} % de {pesos(m.presupuesto)}</dd></div>
            )}
          </dl>
          {m.mes === actual && (
            <form action={guardarPresupuesto} className="flex gap-2">
              <input type="hidden" name="mes" value={m.mes} />
              <input name="monto" inputMode="numeric" placeholder="Presupuesto del mes (COP)" defaultValue={m.presupuesto ?? ""} className="campo" aria-label="Presupuesto del mes" />
              <button className="boton shrink-0">Guardar</button>
            </form>
          )}
          {m.categorias.length > 0 && (
            <details>
              <summary className="cursor-pointer text-sm font-semibold">¿En qué se fue la plata?</summary>
              <div className="mt-3"><Barras filas={m.categorias} formato={pesos} /></div>
            </details>
          )}
        </section>
      ))}
    </main>
  );
}
