import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { hoy, nombreMes, pesos } from "@/lib/fechas";
import { informesPorMes } from "@/lib/informes";
import { Barras, Titulo } from "@/components/ui";
import { GraficoMeses } from "@/components/Graficos";
import { guardarPresupuesto } from "@/app/acciones";

const SEMAFORO = {
  verde: { punto: "bg-menta", texto: "text-menta", borde: "border-menta/25" },
  amarillo: { punto: "bg-oro", texto: "text-oro", borde: "border-oro/25" },
  rojo: { punto: "bg-coral", texto: "text-coral", borde: "border-coral/25" },
  gris: { punto: "bg-tenue", texto: "text-tenue", borde: "border-linea" },
};

function Dato({ t, v, clase = "text-texto" }: { t: string; v: string; clase?: string }) {
  return (
    <div>
      <dt className="text-[10px] uppercase tracking-[0.14em] text-tenue">{t}</dt>
      <dd className={`cifra mt-0.5 text-base ${clase}`}>{v}</dd>
    </div>
  );
}

export default async function Informes() {
  const { supabase } = await requireUser();
  const [movs, pres] = await Promise.all([
    supabase.from("movimientos").select("tipo, monto, fecha, categoria"),
    supabase.from("presupuestos").select("mes, monto"),
  ]);
  const presupuestos = Object.fromEntries((pres.data ?? []).map((p) => [p.mes, Number(p.monto)]));
  const meses = informesPorMes((movs.data ?? []).map((m) => ({ ...m, monto: Number(m.monto) })), presupuestos);
  const actual = hoy().slice(0, 7);

  return (
    <main className="entrada mx-auto max-w-4xl space-y-6">
      <Titulo kicker="Dinero" accion={<Link href="/finanzas" className="boton-fantasma">← Volver</Link>}>Informes</Titulo>

      {meses.length > 1 && (
        <section className="tarjeta">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="display text-xl text-texto">Todos tus meses</h2>
              <p className="text-sm text-tenue">Pasa el cursor por un mes para ver el resumen · tócalo para abrir su tablero</p>
            </div>
            <div className="flex gap-3 text-xs text-suave">
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-texto" />Entró</span>
              <span className="flex items-center gap-1.5"><span className="rayado size-2.5 rounded-sm bg-oro" />Salió</span>
            </div>
          </div>
          <div className="pb-6">
            <GraficoMeses
              serie={[...meses].reverse().map((m) => ({ mes: m.mes, ingresos: m.ingresos, gastos: m.gastos, ahorro: m.ahorro, topCategoria: m.categorias[0]?.nombre ?? null }))}
              elegido={actual} ruta="/finanzas" alto={240} />
          </div>
        </section>
      )}

      {meses.map((m) => {
        const s = SEMAFORO[m.semaforo.color];
        return (
          <section key={m.mes} className={`tarjeta space-y-5 border ${s.borde}`}>
            <div className="flex items-start justify-between gap-3">
              <Link href={`/finanzas?mes=${m.mes}`} className="group/mes">
                <h2 className="display text-3xl capitalize leading-none text-texto group-hover/mes:text-oro">{nombreMes(m.mes)}</h2>
                <span className="text-xs text-tenue group-hover/mes:text-oro">Ver tablero del mes →</span>
              </Link>
              <span className={`flex shrink-0 items-center gap-2 rounded-full border border-linea px-3 py-1 text-xs font-medium ${s.texto}`}>
                <span className={`size-2 rounded-full ${s.punto}`} />{m.semaforo.texto}
              </span>
            </div>

            <p className={`cifra text-4xl font-semibold ${m.balance < 0 ? "text-coral" : "text-menta"}`}>{pesos(m.balance)}</p>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
              <Dato t="Entró" v={pesos(m.ingresos)} />
              <Dato t="Salió" v={pesos(m.gastos)} />
              <Dato t="Ahorro" v={m.ahorro === null ? "—" : `${m.ahorro} %`} clase={m.ahorro !== null && m.ahorro < 0 ? "text-coral" : "text-texto"} />
              <Dato t="Gasto por día" v={pesos(m.gastoDiario)} />
              {m.transferencias > 0 && <Dato t="Por aclarar" v={pesos(m.transferencias)} clase="text-cielo" />}
              {m.presupuesto !== null && <Dato t="Presupuesto" v={`${m.presupuestoUsado} % de ${pesos(m.presupuesto)}`} clase={(m.presupuestoUsado ?? 0) > 100 ? "text-coral" : "text-texto"} />}
            </dl>

            {m.mes === actual && (
              <form action={guardarPresupuesto} className="flex gap-2">
                <input type="hidden" name="mes" value={m.mes} />
                <input name="monto" inputMode="numeric" placeholder="Presupuesto del mes" defaultValue={m.presupuesto ?? ""} className="campo cifra" aria-label="Presupuesto del mes" />
                <button className="boton shrink-0">Guardar</button>
              </form>
            )}

            {m.categorias.length > 0 && (
              <details className="group border-t border-linea pt-4">
                <summary className="flex cursor-pointer items-center justify-between text-sm font-medium text-suave hover:text-texto">
                  ¿En qué se fue la plata? <span className="transition group-open:rotate-45">＋</span>
                </summary>
                <div className="mt-4"><Barras filas={m.categorias} formato={pesos} color="coral" /></div>
              </details>
            )}
          </section>
        );
      })}
    </main>
  );
}
