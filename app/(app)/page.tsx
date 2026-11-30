import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { fechaCorta, hoy, pesos, rangoMes } from "@/lib/fechas";
import { cargarEstudio } from "@/lib/estudio";
import { promptRepaso } from "@/lib/prompt";
import { Anillo } from "@/components/ui";
import { FormMovimiento } from "@/components/formularios";
import { LeccionCard } from "@/components/LeccionCard";
import { CopiarPrompt } from "@/components/CopiarPrompt";
import { alternarHabito, marcarRepaso } from "@/app/acciones";

function saludo() {
  const h = Number(new Intl.DateTimeFormat("es-CO", { hour: "numeric", hour12: false, timeZone: "America/Bogota" }).format(new Date()));
  return h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches";
}

export default async function Hoy() {
  const { supabase } = await requireUser();
  const dia = hoy();
  const { desde, hasta } = rangoMes(dia.slice(0, 7));

  const [estudio, habitos, hechos, movs] = await Promise.all([
    cargarEstudio(supabase),
    supabase.from("habitos").select("id, nombre, categoria").eq("activo", true).order("orden"),
    supabase.from("registros_habito").select("habito_id").eq("fecha", dia),
    supabase.from("movimientos").select("tipo, monto").gte("fecha", desde).lt("fecha", hasta),
  ]);

  const deHoy = estudio.lecciones
    .filter((l) => l.estado === "pendiente" && l.fecha_programada && l.fecha_programada <= dia)
    .sort((a, b) => a.fecha_programada!.localeCompare(b.fecha_programada!) || a.numero - b.numero)
    .slice(0, 2);
  const siguiente = estudio.lecciones
    .filter((l) => l.estado === "pendiente" && l.fecha_programada && l.fecha_programada > dia)
    .sort((a, b) => a.fecha_programada!.localeCompare(b.fecha_programada!) || a.numero - b.numero)[0];
  const repasos = estudio.lecciones.filter((l) => l.proximo && l.proximo <= dia);

  const listaHabitos = habitos.data ?? [];
  const hechosHoy = new Set((hechos.data ?? []).map((r) => r.habito_id));
  const pctHabitos = listaHabitos.length ? Math.round((hechosHoy.size / listaHabitos.length) * 100) : 0;
  const suma = (t: string) => (movs.data ?? []).filter((m) => m.tipo === t).reduce((s, m) => s + Number(m.monto), 0);
  const gastoMes = suma("gasto") - suma("reverso");
  const ingresoMes = suma("ingreso");
  const balance = ingresoMes - gastoMes;

  return (
    <main className="entrada mx-auto max-w-3xl space-y-8">
      {/* Encabezado */}
      <section>
        <p className="kicker capitalize">{fechaCorta(dia)}</p>
        <h1 className="display mt-2 text-[2.6rem] leading-[1.02] text-texto sm:text-5xl">
          {saludo()},<br /><span className="text-oro">a por el día.</span>
        </h1>
        <div className="mt-5 grid grid-cols-3 divide-x divide-linea rounded-3xl border border-linea bg-panel/60">
          <div className="flex items-center gap-3 p-3.5">
            <Anillo pct={pctHabitos} tam={44} grosor={4}><span className="cifra text-[10px] text-suave">{pctHabitos}%</span></Anillo>
            <div className="min-w-0"><p className="text-[10px] uppercase tracking-[0.14em] text-tenue">Hábitos</p><p className="cifra text-lg text-texto">{hechosHoy.size}/{listaHabitos.length}</p></div>
          </div>
          <div className="p-3.5">
            <p className="text-[10px] uppercase tracking-[0.14em] text-tenue">Estudio</p>
            <p className="cifra text-lg text-texto">{deHoy.length} <span className="text-xs text-tenue">lección{deHoy.length === 1 ? "" : "es"}</span></p>
            <p className="text-[11px] text-tenue">{repasos.length ? `${repasos.length} repasos` : "sin repasos"}</p>
          </div>
          <Link href="/finanzas" className="p-3.5">
            <p className="text-[10px] uppercase tracking-[0.14em] text-tenue">Balance mes</p>
            <p className={`cifra truncate text-lg ${balance < 0 ? "text-coral" : "text-menta"}`}>{pesos(balance)}</p>
            <p className="cifra truncate text-[11px] text-tenue">−{pesos(gastoMes)}</p>
          </Link>
        </div>
      </section>

      {/* 1. Estudio */}
      <section className="space-y-4">
        <h2 className="display text-2xl text-texto">La lección de hoy</h2>
        {deHoy.length === 0 ? (
          <div className="tarjeta text-sm text-suave">
            Hoy no tienes lección nueva. Respira.{" "}
            {siguiente && <>La próxima es <b className="text-texto">{siguiente.titulo}</b> el {fechaCorta(siguiente.fecha_programada!)}. </>}
            <Link href="/estudio" className="text-oro underline-offset-4 hover:underline">Ver el mapa →</Link>
          </div>
        ) : (
          deHoy.map((l) => <LeccionCard key={l.id} l={l} />)
        )}

        {repasos.length > 0 && (
          <div className="tarjeta space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="display text-xl text-texto">Repasos pendientes</h3>
              <span className="cifra rounded-full bg-oro/15 px-2.5 py-0.5 text-xs text-oro">{repasos.length}</span>
            </div>
            <CopiarPrompt texto={promptRepaso(repasos.map((r) => ({ titulo: r.titulo, materia: r.materia.nombre })))} etiqueta="Copiar prompt de repaso" />
            <ul className="divide-y divide-linea text-sm">
              {repasos.map((r) => (
                <li key={r.id} className="flex items-center gap-2 py-2.5">
                  <span className="flex-1 text-texto">{r.materia.icono} {r.titulo}</span>
                  <form action={marcarRepaso} className="flex gap-1.5">
                    <input type="hidden" name="id" value={r.id} />
                    <button name="resultado" value="bien" className="rounded-full bg-menta/15 px-3 py-1.5 text-xs font-semibold text-menta">Lo sé</button>
                    <button name="resultado" value="mal" className="rounded-full bg-coral/15 px-3 py-1.5 text-xs font-semibold text-coral">Fallé</button>
                  </form>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 2. Hábitos */}
      <section className="space-y-4">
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
        <div className="tarjeta"><FormMovimiento /></div>
      </section>
    </main>
  );
}
