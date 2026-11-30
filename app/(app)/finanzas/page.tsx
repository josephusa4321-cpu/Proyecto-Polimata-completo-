import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { hoy, mesValido, nombreMes, pesos } from "@/lib/fechas";
import { promptPantallazos } from "@/lib/importar";
import { analizar } from "@/lib/analisis";
import { SelectorMes } from "@/components/ui";
import { BarrasDia, Cambio, Dona, GraficoMeses, PALETA } from "@/components/Graficos";
import { FormMovimiento } from "@/components/formularios";
import { ImportarMovimientos } from "@/components/ImportarMovimientos";
import { TablaMovimientos } from "@/components/TablaMovimientos";
import { Icono } from "@/components/Iconos";

function KpiCard({ titulo, valor, cambio, buenoSiSube, destacado = false, nota }: {
  titulo: string; valor: string; cambio: number | null; buenoSiSube: boolean; destacado?: boolean; nota?: string;
}) {
  return (
    <div className={`flex flex-col justify-between rounded-[1.5rem] p-4 ${destacado ? "bg-gradient-to-br from-oro-2 to-oro text-white shadow-[0_12px_28px_-12px_rgb(242_88_42/0.7)]" : "bg-panel-2"}`}>
      <p className={`text-[13px] font-medium ${destacado ? "text-white/85" : "text-suave"}`}>{titulo}</p>
      <p className={`cifra mt-3 truncate text-[1.45rem] leading-none ${destacado ? "text-white" : "text-texto"}`}>{valor}</p>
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
    </div>
  );
}

export default async function Finanzas(props: PageProps<"/finanzas">) {
  const mes = mesValido((await props.searchParams).mes);
  const { supabase } = await requireUser();
  const { data } = await supabase
    .from("movimientos")
    .select("id, tipo, concepto, monto, fecha, categoria, subcategoria, comentario")
    .order("fecha", { ascending: false }).order("created_at", { ascending: false });

  const todos = (data ?? []).map((m) => ({ ...m, monto: Number(m.monto) }));
  const delMes = todos.filter((m) => m.fecha.startsWith(mes));
  const a = analizar(todos, mes);
  const { actual: t, anterior: p } = a;
  const pctGastado = t.ingresos > 0 ? Math.round((t.gastos / t.ingresos) * 100) : null;
  const dia = hoy();
  const top = a.categorias.slice(0, 7);
  const resto = a.categorias.slice(7).reduce((s, c) => s + c.valor, 0);
  const partes = resto > 0 ? [...top, { nombre: "Otras", valor: resto }] : top;

  return (
    <main className="entrada space-y-5">
      {/* Encabezado */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="display text-3xl text-texto sm:text-4xl">Tu dinero</h1>
          <p className="mt-1 text-sm text-suave">Qué entró, qué salió y en qué se fue la plata en <span className="capitalize">{nombreMes(mes)}</span>.</p>
        </div>
        <SelectorMes mes={mes} ruta="/finanzas" />
      </div>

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
          <KpiCard titulo="Ingresos" valor={pesos(t.ingresos)} cambio={cambioSeguro(t.ingresos, p.ingresos)} buenoSiSube destacado />
          <KpiCard titulo="Gastos" valor={pesos(t.gastos)} cambio={cambioSeguro(t.gastos, p.gastos)} buenoSiSube={false} />
          <KpiCard titulo="Ahorro" valor={t.ahorro === null ? "—" : `${t.ahorro}%`} cambio={t.ahorro !== null && p.ahorro !== null ? t.ahorro - p.ahorro : null} buenoSiSube nota="puntos vs anterior" />
          <KpiCard titulo="Gasto por día" valor={pesos(t.gastoDiario)} cambio={cambioSeguro(t.gastoDiario, p.gastoDiario)} buenoSiSube={false} />
        </section>
      </div>

      {/* Fila 2: categorías + comercios */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="tarjeta lg:col-span-7">
          <div className="mb-5 flex items-start justify-between gap-3">
            <div>
              <h2 className="display text-xl text-texto">¿En qué se fue la plata?</h2>
              <p className="text-sm text-tenue">Gastos por categoría y cambio frente al mes anterior</p>
            </div>
          </div>
          {a.categorias.length === 0 ? (
            <p className="py-10 text-center text-sm text-tenue">Sin gastos este mes.</p>
          ) : (
            <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
              <Dona partes={partes} centro={pesos(t.gastos)} subtitulo={`${a.categorias.length} categorías`} tam={190} />
              <ul className="w-full flex-1 space-y-2.5">
                {partes.map((c, i) => {
                  const info = a.categorias.find((x) => x.nombre === c.nombre);
                  return (
                    <li key={c.nombre} className="flex items-center gap-3 text-sm">
                      <span className="size-2.5 shrink-0 rounded-full" style={{ background: PALETA[i % PALETA.length] }} />
                      <span className="min-w-0 flex-1 truncate text-texto">{c.nombre}</span>
                      <span className="cifra w-12 text-right text-xs text-tenue">{t.gastos ? Math.round((c.valor / (a.categorias.reduce((s, x) => s + x.valor, 0) || 1)) * 100) : 0}%</span>
                      <span className="cifra w-24 text-right text-texto">{pesos(c.valor)}</span>
                      <span className="hidden w-16 text-right sm:block">{info ? <Cambio valor={info.cambio} buenoSiSube={false} /> : null}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>

        <section className="tarjeta lg:col-span-5">
          <h2 className="display text-xl text-texto">Dónde más gastaste</h2>
          <p className="mb-5 text-sm text-tenue">Los comercios y personas que más se llevaron</p>
          {a.comercios.length === 0 ? (
            <p className="py-10 text-center text-sm text-tenue">Sin gastos este mes.</p>
          ) : (
            <ol className="space-y-3.5">
              {a.comercios.map((c, i) => (
                <li key={c.nombre}>
                  <div className="flex items-baseline gap-3 text-sm">
                    <span className={`cifra grid size-6 shrink-0 place-items-center rounded-full text-[11px] ${i === 0 ? "bg-oro text-white" : "bg-panel-2 text-suave"}`}>{i + 1}</span>
                    <span className="min-w-0 flex-1 truncate font-medium text-texto">{c.nombre}</span>
                    <span className="text-[11px] text-tenue">{c.veces} {c.veces === 1 ? "vez" : "veces"}</span>
                    <span className="cifra w-24 text-right text-texto">{pesos(c.valor)}</span>
                  </div>
                  <div className="ml-9 mt-1.5 h-1.5 overflow-hidden rounded-full bg-panel-2">
                    <div className={`h-full rounded-full ${i === 0 ? "bg-oro" : "bg-texto/70"}`} style={{ width: `${(c.valor / a.comercios[0].valor) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      {/* Fila 3: tendencia + gasto diario */}
      <div className="grid gap-5 lg:grid-cols-12">
        <section className="tarjeta lg:col-span-7">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="display text-xl text-texto">Entradas vs salidas</h2>
              <p className="text-sm text-tenue">Últimos 8 meses · toca un mes para verlo</p>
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
          <p className="mb-5 text-sm text-tenue">La barra naranja es el día que más gastaste</p>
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
            <p className="text-sm text-tenue">{delMes.length} en <span className="capitalize">{nombreMes(mes)}</span> · toca una celda para corregirla</p>
          </div>
        </div>
        <TablaMovimientos filas={delMes} mes={mes} />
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
          <div className="mt-5"><ImportarMovimientos prompt={promptPantallazos(hoy())} /></div>
        </details>
        <details className="tarjeta group">
          <summary className="flex cursor-pointer items-center justify-between gap-3">
            <span>
              <span className="display block text-xl text-texto">Anotar a mano</span>
              <span className="text-sm text-tenue">Un movimiento suelto</span>
            </span>
            <span className="grid size-8 place-items-center rounded-full bg-panel-2 text-suave transition group-open:rotate-45">＋</span>
          </summary>
          <div className="mt-5"><FormMovimiento completo /></div>
        </details>
      </div>
    </main>
  );
}

function cambioSeguro(actual: number, previo: number) {
  return previo > 0 ? Math.round(((actual - previo) / previo) * 100) : null;
}
