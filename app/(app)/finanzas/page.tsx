import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { fechaCorta, mesValido, pesos, rangoMes } from "@/lib/fechas";
import { Barras, Kpi, SelectorMes, Titulo, agrupar } from "@/components/ui";
import { FormMovimiento } from "@/components/formularios";
import { borrarMovimiento } from "@/app/acciones";

export default async function Finanzas(props: PageProps<"/finanzas">) {
  const mes = mesValido((await props.searchParams).mes);
  const { desde, hasta } = rangoMes(mes);
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("movimientos")
    .select("id, tipo, concepto, monto, fecha, categoria, subcategoria, comentario")
    .gte("fecha", desde).lt("fecha", hasta)
    .order("fecha", { ascending: false }).order("created_at", { ascending: false });

  const movs = (data ?? []).map((m) => ({ ...m, monto: Number(m.monto) }));
  const gastos = movs.filter((m) => m.tipo === "gasto");
  const ingresos = movs.filter((m) => m.tipo === "ingreso");
  const totalG = gastos.reduce((s, m) => s + m.monto, 0) - movs.filter((m) => m.tipo === "reverso").reduce((s, m) => s + m.monto, 0);
  const totalI = ingresos.reduce((s, m) => s + m.monto, 0);

  return (
    <main className="space-y-5">
      <Titulo accion={<SelectorMes mes={mes} ruta="/finanzas" />}>Finanzas</Titulo>
      <Link href="/informes" className="tarjeta flex items-center justify-between text-sm font-semibold text-marca">📊 Ver informes de todos los meses <span>→</span></Link>

      <section className="grid grid-cols-3 gap-2">
        <Kpi titulo="Ingresos" valor={pesos(totalI)} detalle={`${ingresos.length} movimientos`} />
        <Kpi titulo="Gastos" valor={pesos(totalG)} detalle={`${gastos.length} movimientos`} />
        <Kpi titulo="Balance" valor={pesos(totalI - totalG)} tono={totalI - totalG < 0 ? "mal" : "bien"} />
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="tarjeta">
          <h2 className="mb-3 font-semibold">Nuevo movimiento</h2>
          <FormMovimiento completo />
        </section>
        <section className="tarjeta">
          <h2 className="mb-3 font-semibold">¿En qué se fue la plata?</h2>
          <Barras filas={agrupar(gastos, (m) => m.categoria, (m) => m.monto)} formato={pesos} />
        </section>
      </div>

      <section className="tarjeta">
        <h2 className="mb-2 font-semibold">Movimientos del mes</h2>
        {movs.length === 0 ? (
          <p className="text-sm text-zinc-500">Sin movimientos este mes.</p>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {movs.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{m.concepto}</p>
                  <p className="truncate text-xs text-zinc-500">
                    {fechaCorta(m.fecha)} · {m.categoria}{m.subcategoria ? ` · ${m.subcategoria}` : ""}{m.comentario ? ` · ${m.comentario}` : ""}
                  </p>
                </div>
                <span className={`tabular-nums font-semibold ${m.tipo === "ingreso" ? "text-marca" : ""}`}>
                  {m.tipo === "ingreso" ? "+" : "−"}{pesos(m.monto)}
                </span>
                <form action={borrarMovimiento}>
                  <input type="hidden" name="id" value={m.id} />
                  <button className="rounded px-1.5 text-zinc-400 hover:bg-red-50 hover:text-red-600" aria-label={`Borrar ${m.concepto}`}>×</button>
                </form>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
