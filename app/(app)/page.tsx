import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { cuando, diaDe, diasEntre, fechaCorta, hoy, pesos, rangoMes } from "@/lib/fechas";
import { traerTodo } from "@/lib/paginar";
import { siguienteEnRuta } from "@/lib/universo";
import { Anillo } from "@/components/ui";
import { FormMovimiento } from "@/components/formularios";
import { alternarHabito } from "@/app/acciones";
import { aCuenta, enPesos, trmHoy } from "@/lib/cuentas";
import { sugerencias } from "@/lib/ahora";
import { QueHago } from "@/components/QueHago";

type PasoRuta = { id: string; padre_id: string | null; tipo: string; titulo: string; orden: number; estado: string; ficha_en: string | null };

function saludo() {
  const h = Number(new Intl.DateTimeFormat("es-CO", { hour: "numeric", hour12: false, timeZone: "America/Bogota" }).format(new Date()));
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

export default async function Hoy() {
  const { supabase } = await requireUser();
  const dia = hoy();
  const { desde, hasta } = rangoMes(dia.slice(0, 7));

  const [aprendiendoQ, arbolesQ, avanceQ, habitos, hechos, movs, repasoQ, recienteQ, cuentasQ, ultimaQ, trm, cuadresQ, anotadoQ, ciegoQ] = await Promise.all([
    supabase.from("nodos").select("id, titulo, arbol_id, ficha_en, repaso_proximo").eq("estado", "aprendiendo").eq("archivado", false).in("tipo", ["tema", "reto"]).order("actualizado", { ascending: false }).limit(7),
    supabase.from("nodos").select("id, titulo, icono").eq("tipo", "arbol"),
    supabase.from("avance_arboles").select("hechos, aprendiendo"),
    supabase.from("habitos").select("id, nombre, categoria").eq("activo", true).order("orden"),
    supabase.from("registros_habito").select("habito_id").eq("fecha", dia),
    supabase.from("movimientos").select("tipo, monto").gte("fecha", desde).lt("fecha", hasta),
    supabase.from("nodos").select("id", { count: "exact", head: true }).not("ficha", "is", null).eq("archivado", false).lte("repaso_proximo", dia),
    supabase.from("nodos").select("arbol_id").in("tipo", ["tema", "reto"]).in("estado", ["aprendiendo", "hecho"]).eq("archivado", false)
      .not("arbol_id", "is", null).order("actualizado", { ascending: false }).limit(1),
    supabase.from("saldos_cuentas").select("*").order("orden"),
    supabase.from("movimientos").select("cuenta_id").not("cuenta_id", "is", null).order("created_at", { ascending: false }).limit(1),
    trmHoy(),
    // Para «¿Qué hago ahora?»: último cuadre de cada cuenta, último movimiento anotado y un tema con diagrama.
    supabase.from("cuadres").select("cuenta_id, created_at").order("created_at", { ascending: false }).limit(200),
    supabase.from("movimientos").select("created_at").order("created_at", { ascending: false }).limit(1),
    supabase.from("nodos").select("id, titulo").ilike("ficha->>concepto", "%mermaid%").eq("archivado", false).gt("repaso_proximo", dia)
      .order("repaso_proximo").limit(1),
  ]);
  const cuentas = (cuentasQ.data ?? []).map(aCuenta);
  const plata = cuentas.reduce((s, c) => s + enPesos(c, trm?.valor ?? null), 0);

  const porRepasar = repasoQ.count ?? 0;
  // «Sigue con»: el tema que dejaste a medias (sin ficha) o, si no hay, el siguiente del árbol en el que andabas.
  let sigue: { id: string; titulo: string; arbol_id: string; aMedias: boolean } | null = null;
  const aMedias = (aprendiendoQ.data ?? []).find((t) => !t.ficha_en);
  if (aMedias) sigue = { id: aMedias.id, titulo: aMedias.titulo, arbol_id: aMedias.arbol_id, aMedias: true };
  const arbolReciente = recienteQ.data?.[0]?.arbol_id as string | undefined;
  if (!sigue && arbolReciente) {
    const ruta = await traerTodo<PasoRuta>((a, b) =>
      supabase.from("nodos").select("id, padre_id, tipo, titulo, orden, estado, ficha_en").eq("arbol_id", arbolReciente).eq("archivado", false).order("orden").order("id").range(a, b));
    const n = siguienteEnRuta(ruta, arbolReciente);
    if (n) sigue = { id: n.id, titulo: n.titulo, arbol_id: arbolReciente, aMedias: n.estado === "aprendiendo" && !n.ficha_en };
  }
  const aprendiendo = (aprendiendoQ.data ?? []).filter((t) => t.id !== sigue?.id).slice(0, 6);
  const arboles = new Map((arbolesQ.data ?? []).map((x) => [x.id, x]));
  const dominados = (avanceQ.data ?? []).reduce((t, x) => t + x.hechos, 0);
  const enCurso = (avanceQ.data ?? []).reduce((t, x) => t + x.aprendiendo, 0);

  const listaHabitos = habitos.data ?? [];
  const hechosHoy = new Set((hechos.data ?? []).map((r) => r.habito_id));
  const pctHabitos = listaHabitos.length ? Math.round((hechosHoy.size / listaHabitos.length) * 100) : 0;
  const suma = (t: string) => (movs.data ?? []).filter((m) => m.tipo === t).reduce((s, m) => s + Number(m.monto), 0);
  const gastoMes = suma("gasto") - suma("reverso");
  const ingresoMes = suma("ingreso");

  const ultimoCuadre = new Map<string, string>();
  for (const q of cuadresQ.data ?? []) if (!ultimoCuadre.has(q.cuenta_id)) ultimoCuadre.set(q.cuenta_id, q.created_at);
  const anotado = anotadoQ.data?.[0]?.created_at as string | undefined;
  const ciego = ciegoQ.data?.[0];
  const ahora = sugerencias({
    porRepasar,
    sigue: sigue && { id: sigue.id, titulo: sigue.titulo, arbolId: sigue.arbol_id, aMedias: sigue.aMedias },
    ciego: ciego ? { id: ciego.id, titulo: ciego.titulo } : null,
    cuentas: cuentas.map((c) => {
      const q = ultimoCuadre.get(c.id);
      return { nombre: c.nombre, dias: q ? diasEntre(diaDe(q), dia) : null };
    }),
    diasSinAnotar: anotado ? diasEntre(diaDe(anotado), dia) : null,
    habitosFaltan: listaHabitos.length - hechosHoy.size,
  });

  return (
    <main className="entrada mx-auto max-w-3xl space-y-8">
      {/* Encabezado */}
      <section>
        <p className="kicker capitalize">{fechaCorta(dia)}</p>
        <h1 className="display mt-2 text-[2.6rem] leading-[1.02] text-texto sm:text-5xl">
          {saludo()},<br /><span className="text-oro">a por el día.</span>
        </h1>
        <div className="mt-5 grid grid-cols-2 rounded-3xl border border-linea bg-panel/60 sm:grid-cols-3">
          <div className="flex items-center gap-3 border-r border-linea p-3.5">
            <Anillo pct={pctHabitos} tam={44} grosor={4}><span className="cifra text-[10px] text-suave">{pctHabitos}%</span></Anillo>
            <div className="min-w-0"><p className="text-[10px] uppercase tracking-[0.14em] text-tenue">Hábitos</p><p className="cifra text-lg text-texto">{hechosHoy.size}/{listaHabitos.length}</p></div>
          </div>
          <div className="p-3.5 sm:border-r sm:border-linea">
            <p className="text-[10px] uppercase tracking-[0.14em] text-tenue">Estudio</p>
            <p className="cifra text-lg text-texto">{enCurso} <span className="text-xs text-tenue">aprendiendo</span></p>
            <p className="text-[11px] text-tenue">{dominados} dominados</p>
          </div>
          <Link href="/finanzas" className="col-span-2 flex items-baseline justify-between gap-3 border-t border-linea p-3.5 sm:col-span-1 sm:block sm:border-t-0">
            <p className="shrink-0 text-[10px] uppercase tracking-[0.14em] text-tenue">{cuentas.length ? "Tu plata" : "Ingresos mes"}</p>
            <p className={`cifra min-w-0 truncate text-lg ${plata < 0 ? "text-coral" : "text-menta"}`}>{pesos(cuentas.length ? plata : ingresoMes)}</p>
            <p className="cifra shrink-0 text-[11px] text-tenue">{gastoMes >= 0 ? "−" : "+"}{pesos(Math.abs(gastoMes))} este mes</p>
          </Link>
        </div>
      </section>

      <QueHago opciones={ahora} />

      {/* 1. Estudio */}
      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <h2 className="display text-2xl text-texto">Estudio de hoy</h2>
          <Link href="/estudio" className="text-xs text-tenue hover:text-oro">🌌 Mi universo →</Link>
        </div>
        {porRepasar > 0 && (
          <Link href="/estudio/repasar" className="tarjeta latido group flex items-center gap-4 transition hover:-translate-y-0.5">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-oro text-2xl" aria-hidden>🧠</span>
            <span className="min-w-0 flex-1">
              <span className="kicker block">Repasar hoy</span>
              <span className="block text-base font-semibold text-texto">{porRepasar} {porRepasar === 1 ? "tema te espera" : "temas te esperan"}</span>
              <span className="block text-xs text-tenue">Unos minutos, sin mirar la ficha.</span>
            </span>
            <span className="text-sm font-semibold text-oro group-hover:translate-x-0.5">Empezar →</span>
          </Link>
        )}
        {sigue && (
          <Link href={`/estudio/arbol/${sigue.arbol_id}?n=${sigue.id}`} className="tarjeta group flex items-center gap-4 transition hover:-translate-y-0.5">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[#ffc8a8] text-2xl" aria-hidden>{arboles.get(sigue.arbol_id)?.icono ?? "🌱"}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-tenue">Sigue con</span>
              <span className="line-clamp-2 text-base font-semibold leading-snug text-texto">{sigue.titulo}</span>
              <span className="block truncate text-xs text-tenue">{arboles.get(sigue.arbol_id)?.titulo}</span>
            </span>
            <span className="text-sm font-semibold text-oro group-hover:translate-x-0.5">Estudiar →</span>
          </Link>
        )}
        {aprendiendo.length > 0 && (
          <div>
            <p className="etiqueta">Lo que estás aprendiendo</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {aprendiendo.map((t) => {
                const a = t.arbol_id ? arboles.get(t.arbol_id) : null;
                const estado = !t.ficha_en
                  ? "Falta pegar la ficha"
                  : t.repaso_proximo && t.repaso_proximo <= dia ? "Toca repasar" : t.repaso_proximo ? `Repaso ${cuando(t.repaso_proximo, dia)}` : "Ficha guardada";
                return (
                  <li key={t.id}>
                    <Link href={`/estudio/arbol/${t.arbol_id}?n=${t.id}`} className="tarjeta group flex items-center gap-3 transition hover:-translate-y-0.5">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#ffc8a8] text-lg" aria-hidden>{a?.icono ?? "🌱"}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11px] text-tenue">{a?.titulo}</span>
                        <span className="line-clamp-2 text-sm font-semibold leading-snug text-texto">{t.titulo}</span>
                        <span className="block text-[11px] text-tenue">{estado}</span>
                      </span>
                      <span className="text-xs font-semibold text-oro group-hover:translate-x-0.5">Seguir →</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {!porRepasar && !sigue && aprendiendo.length === 0 && (
          <div className="tarjeta text-sm text-suave">
            Todavía no tienes temas en curso. Abre <Link href="/estudio" className="font-semibold text-oro underline-offset-4 hover:underline">tu universo</Link>, elige un tema y copia su prompt.
          </div>
        )}
      </section>

      {/* 2. Hábitos */}
      <section id="habitos" className="scroll-mt-6 space-y-4">
        <div className="flex items-end justify-between">
          <h2 className="display text-2xl text-texto">Hábitos</h2>
          <Link href="/habitos" className="text-xs text-tenue hover:text-oro">Ver mes →</Link>
        </div>
        {listaHabitos.length === 0 ? (
          <p className="text-sm text-tenue">Aún no tienes hábitos. <Link href="/habitos" className="text-oro">Créalos aquí</Link>.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {listaHabitos.map((h) => {
              const hecho = hechosHoy.has(h.id);
              return (
                <li key={h.id}>
                  <form action={alternarHabito}>
                    <input type="hidden" name="habito_id" value={h.id} />
                    <input type="hidden" name="fecha" value={dia} />
                    <input type="hidden" name="hecho" value={hecho ? "1" : "0"} />
                    <button className={`group flex w-full items-center gap-2.5 rounded-2xl border px-3 py-3 text-left text-sm transition active:scale-[.97] ${
                      hecho ? "border-oro/40 bg-oro/10 text-texto" : "border-linea bg-panel/60 text-suave hover:border-linea-2 hover:text-texto"}`}>
                      <span className={`grid size-6 shrink-0 place-items-center rounded-full border text-xs transition ${hecho ? "border-oro bg-oro text-tinta" : "border-linea-2"}`}>{hecho ? "✓" : ""}</span>
                      <span className={`min-w-0 flex-1 truncate ${hecho ? "line-through decoration-oro/50" : ""}`}>{h.nombre}</span>
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 3. Dinero rápido */}
      <section className="space-y-4">
        <div className="flex items-end justify-between">
          <h2 className="display text-2xl text-texto">Anotar plata</h2>
          <Link href="/finanzas#pantallazos" className="text-xs text-tenue hover:text-oro">¿Tienes pantallazos? →</Link>
        </div>
        <div className="tarjeta"><FormMovimiento cuentas={cuentas} cuentaInicial={ultimaQ.data?.[0]?.cuenta_id ?? null} hoy={dia} /></div>
      </section>
    </main>
  );
}
