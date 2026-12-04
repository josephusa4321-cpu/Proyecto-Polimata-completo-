import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { hoy, mesValido, nombreMes, pesos } from "@/lib/fechas";
import { promptPantallazos } from "@/lib/importar";
import { analizar } from "@/lib/analisis";
import { SelectorMes } from "@/components/ui";
import { BarrasDia, Cambio, Categorias, CategoriasAnillos, GraficoMeses, Ranking } from "@/components/Graficos";
import { FormMovimiento } from "@/components/formularios";
import { ImportarMovimientos } from "@/components/ImportarMovimientos";
import { TablaMovimientos } from "@/components/TablaMovimientos";
import { Icono } from "@/components/Iconos";
import { TuPlata } from "@/components/TuPlata";
import { AbrirAncla } from "@/components/AbrirAncla";
import { aCuenta, trmHoy } from "@/lib/cuentas";

function KpiCard({ titulo, valor, cambio, buenoSiSube, destacado = false, nota, antes, ayuda }: {
  titulo: string; valor: string; cambio: number | null; buenoSiSube: boolean; destacado?: boolean; nota?: string; antes?: string; ayuda?: string;
}) {
  return (
    <div tabIndex={0} className={`group relative flex flex-col justify-between rounded-[1.5rem] p-4 outline-none transition hover:-translate-y-0.5 focus:-translate-y-0.5 ${destacado ? "bg-gradient-to-br from-oro-2 to-oro text-white shadow-[0_12px_28px_-12px_rgb(242_88_42/0.7)]" : "bg-panel-2"}`}>
      <p className={`text-[13px] font-medium ${destacado ? "text-white/85" : "text-suave"}`}>{titulo}</p>
      <p className={`cifra mt-3 truncate text-[1.15rem] leading-none sm:text-[1.45rem] ${destacado ? "text-white" : "text-texto"}`}>{valor}</p>
      <div className="mt-2.5 flex items-center gap-1.5">
        {destacado ? (
          <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-semibold text-white">
            {cambio === null ? "—" : `${cambio > 0 ? "↑" : cambio < 0 ? "↓" : "="} ${Math.abs(cambio)}%`}
          </span>
        ) : (
          <Cambio valor={cambio} buenoSiSube={buenoSiSube} />
        )}
        <span className={`text-[11px] ${destacado ? "text-white/75" : "text-tenue"}`}>{nota ?? "vs mes anterior"}</span>
      </div>
      {(antes || ayuda) && (
        <div role="tooltip" className="pointer-events-none absolute inset-x-2 top-full z-20 mt-2 hidden rounded-2xl bg-texto p-3 text-xs text-white shadow-[0_16px_40px_-12px_rgb(17_19_24/0.5)] group-hover:block group-focus:block">
          {antes && <p className="flex justify-between gap-2"><span className="text-white/60">Mes anterior</span><span className="cifra">{antes}</span></p>}
          {ayuda && <p className="mt-1 text-white/70">{ayuda}</p>}
        </div>
      )}
    </div>
  );
}

export default async function Finanzas(props: PageProps<"/finanzas">) {
  const mes = mesValido((await props.searchParams).mes);
  const { supabase } = await requireUser();
  const [{ data }, { data: filasCuentas }, trm] = await Promise.all([
    supabase
      .from("movimientos")
      .select("id, tipo, concepto, monto, fecha, categoria, subcategoria, comentario, cuenta_id, destino_id, monto_original, created_at")
      .order("fecha", { ascending: false }).order("created_at", { ascending: false }),
    supabase.from("saldos_cuentas").select("*").order("orden"),
    trmHoy(),
  ]);
  const cuentas = (filasCuentas ?? []).map(aCuenta);

  const todos = (data ?? []).map((m) => ({ ...m, monto: Number(m.monto), monto_original: m.monto_original == null ? null : Number(m.monto_original) }));
  // La cuenta que usaste por última vez queda elegida al anotar.
  const ultimaCuenta = [...todos].sort((x, y) => y.created_at.localeCompare(x.created_at)).find((m) => m.cuenta_id)?.cuenta_id ?? null;
  const delMes = todos.filter((m) => m.fecha.startsWith(mes));
  const a = analizar(todos, mes);
  const { actual: t, anterior: p } = a;
  const pctGastado = t.ingresos > 0 ? Math.round((t.gastos / t.ingresos) * 100) : null;
  const dia = hoy();
  const top = a.categorias.slice(0, 7).map((c) => ({ nombre: c.nombre, valor: c.valor, veces: c.veces, antes: c.antes, cambio: c.cambio }));
  const otras = a.categorias.slice(7);
  const partes = otras.length
    ? [...top, { nombre: `Otras (${otras.length})`, valor: otras.reduce((s, c) => s + c.valor, 0), veces: otras.reduce((s, c) => s + c.veces, 0) }]
    : top;

  return (
    <main className="entrada space-y-5">
      <AbrirAncla />
      {/* Encabezado */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="display text-3xl text-texto sm:text-4xl">Tu dinero</h1>
          <p className="mt-1 text-sm text-suave">Qué entró, qué salió y en qué se fue la plata en {nombreMes(mes).toLowerCase()}.</p>
        </div>
        <div className="flex items-center gap-2">
          <SelectorMes mes={mes} ruta="/finanzas" />
          <a href="#anotar" aria-label="Anotar un movimiento" className="grid size-11 place-items-center rounded-full bg-texto text-xl text-white shadow-[0_8px_20px_-8px_rgb(17_19_24/0.5)] transition active:scale-95">+</a>
        </div>
      </div>

      <TuPlata cuentas={cuentas} trm={trm} />

      {/* Fila 1: balance + indicadores */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="tarjeta flex flex-col justify-between lg:col-span-4">
          <div>
            <p className="text-sm font-medium text-suave">Balance del mes</p>
            <p className={`cifra mt-2 text-[2.4rem] leading-none ${t.balance < 0 ? "text-coral" : "text-texto"}`}>{pesos(t.balance)}</p>
            <div className="mt-3 flex items-center gap-2">
              <Cambio valor={p.balance !== 0 ? Math.round(((t.balance - p.balance) / Math.abs(p.balance)) * 100) : null} buenoSiSube />
              <span className="text-xs text-tenue">vs {nombreMes(a.serie[6].mes).split(" ")[0]}</span>
            </div>
          </div>
          {pctGastado !== null && (
            <div className="mt-6">
              <div className="mb-2 flex justify-between text-xs">
                <span className="font-medium text-texto">Gastaste el {pctGastado}% de lo que entró</span>
                <span className="text-tenue">{pesos(t.ingresos)}</span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-panel-3">
                <div className={`rayado h-full rounded-full ${pctGastado >= 100 ? "bg-coral" : "bg-oro"}`} style={{ width: `${Math.min(100, pctGastado)}%` }} />
              </div>
            </div>
          )}
          <div className="mt-6 grid grid-cols-2 gap-2">
            <a href="#pantallazos" className="boton py-3"><Icono nombre="camara" className="size-4" /> Registrar</a>
            <Link href="/informes" className="boton-fantasma py-3">Informes</Link>
          </div>
        </section>

        <section className="tarjeta grid grid-cols-2 gap-3 lg:col-span-8 lg:grid-cols-4">
          <KpiCard titulo="Ingresos" valor={pesos(t.ingresos)} cambio={cambioSeguro(t.ingresos, p.ingresos)} buenoSiSube destacado antes={pesos(p.ingresos)} ayuda="Todo lo que entró: nómina, pagos y otros ingresos." />
          <KpiCard titulo="Gastos" valor={pesos(t.gastos)} cambio={cambioSeguro(t.gastos, p.gastos)} buenoSiSube={false} antes={pesos(p.gastos)} ayuda="Gastos menos devoluciones. Las transferencias por aclarar no cuentan." />
          <KpiCard titulo="Ahorro" valor={t.ahorro === null ? "—" : `${t.ahorro}%`} cambio={t.ahorro !== null && p.ahorro !== null ? t.ahorro - p.ahorro : null} buenoSiSube nota="puntos vs anterior" antes={p.ahorro === null ? "—" : `${p.ahorro}%`} ayuda="Qué parte de lo que entró no se gastó. Sano: 10% o más." />
          <KpiCard titulo="Gasto por día" valor={pesos(t.gastoDiario)} cambio={cambioSeguro(t.gastoDiario, p.gastoDiario)} buenoSiSube={false} antes={pesos(p.gastoDiario)} ayuda="Gastos del mes divididos entre los días que van." />
        </section>
      </div>

      {/* Fila 2: categorías + comercios */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="tarjeta lg:col-span-7">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <h2 className="display text-xl text-texto">¿En qué se fue la plata?</h2>
              <p className="text-sm text-tenue">Toca una categoría para ver el detalle</p>
            </div>
          </div>
          {a.categorias.length === 0 ? (
            <p className="py-10 text-center text-sm text-tenue">Sin gastos este mes.</p>
          ) : (
            <>
              <div className="sm:hidden"><CategoriasAnillos partes={partes} /></div>
              <div className="hidden sm:block"><Categorias partes={partes} tam={200} /></div>
            </>
          )}
        </section>

        <section className="tarjeta lg:col-span-5">
          <h2 className="display text-xl text-texto">Dónde más gastaste</h2>
          <p className="mb-4 text-sm text-tenue">Los comercios y personas que más se llevaron</p>
          {a.comercios.length === 0 ? (
            <p className="py-10 text-center text-sm text-tenue">Sin gastos este mes.</p>
          ) : (
            <Ranking filas={a.comercios} total={a.categorias.reduce((x, c) => x + c.valor, 0)} />
          )}
        </section>
      </div>

      {/* Fila 3: tendencia + gasto diario */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="tarjeta lg:col-span-7">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="display text-xl text-texto">Entradas vs salidas</h2>
              <p className="text-sm text-tenue">Últimos 8 meses · toca una barra para ver el detalle</p>
            </div>
            <div className="flex gap-3 text-xs text-suave">
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-texto" />Entró</span>
              <span className="flex items-center gap-1.5"><span className="rayado size-2.5 rounded-sm bg-oro" />Salió</span>
            </div>
          </div>
          <div className="pb-6"><GraficoMeses serie={a.serie} elegido={mes} ruta="/finanzas" /></div>
        </section>

        <section className="tarjeta flex flex-col lg:col-span-5">
          <h2 className="display text-xl text-texto">Gasto día a día</h2>
          <p className="mb-5 text-sm text-tenue">Toca un día para ver en qué se fue</p>
          <BarrasDia dias={a.porDia} hoyDia={dia.startsWith(mes) ? Number(dia.slice(8)) : null} />
          {a.mayor && (
            <div className="mt-auto flex items-center gap-3 rounded-2xl bg-panel-2 p-3.5 pt-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-oro/10 text-lg">💸</span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] text-tenue">Tu gasto más grande del mes</p>
                <p className="truncate text-sm font-semibold text-texto">{a.mayor.concepto}</p>
              </div>
              <span className="cifra text-sm text-coral">−{pesos(a.mayor.monto)}</span>
            </div>
          )}
        </section>
      </div>

      {/* Fila 4: hoja de movimientos */}
      <section className="tarjeta">
        <div className="mb-4 flex items-end justify-between gap-3">
          <div>
            <h2 className="display text-xl text-texto">Movimientos</h2>
            <p className="text-sm text-tenue">{delMes.length} en {nombreMes(mes).toLowerCase()} · toca una celda para corregirla</p>
          </div>
        </div>
        <TablaMovimientos filas={delMes} mes={mes} cuentas={cuentas} />
      </section>

      {/* Fila 5: registrar */}
      <div className="grid gap-5 lg:grid-cols-2">
        <details id="pantallazos" className="tarjeta group scroll-mt-6" open={delMes.length === 0}>
          <summary className="flex cursor-pointer items-center justify-between gap-3">
            <span>
              <span className="display block text-xl text-texto">Registrar desde pantallazos</span>
              <span className="text-sm text-tenue">Con ChatGPT, Gemini o cualquier IA</span>
            </span>
            <span className="grid size-8 place-items-center rounded-full bg-panel-2 text-suave transition group-open:rotate-45">＋</span>
          </summary>
          <div className="mt-5"><ImportarMovimientos prompt={promptPantallazos(dia, cuentas.map((c) => c.nombre))} /></div>
        </details>
        <details id="anotar" className="tarjeta group scroll-mt-6">
          <summary className="flex cursor-pointer items-center justify-between gap-3">
            <span>
              <span className="display block text-xl text-texto">Anotar a mano</span>
              <span className="text-sm text-tenue">Un movimiento suelto</span>
            </span>
            <span className="grid size-8 place-items-center rounded-full bg-panel-2 text-suave transition group-open:rotate-45">＋</span>
          </summary>
          <div className="mt-5"><FormMovimiento completo cuentas={cuentas} cuentaInicial={ultimaCuenta} hoy={dia} /></div>
        </details>
      </div>
    </main>
  );
}

function cambioSeguro(actual: number, previo: number) {
  return previo > 0 ? Math.round(((actual - previo) / previo) * 100) : null;
}
