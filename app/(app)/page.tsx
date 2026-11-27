import Link from "next/link";
import { requireUser } from "@/lib/supabase/server";
import { fechaCorta, hoy, pesos, rangoMes } from "@/lib/fechas";
import { cargarEstudio } from "@/lib/estudio";
import { promptRepaso } from "@/lib/prompt";
import { Kpi } from "@/components/ui";
import { FormMovimiento } from "@/components/formularios";
import { LeccionCard } from "@/components/LeccionCard";
import { CopiarPrompt } from "@/components/CopiarPrompt";
import { alternarHabito, marcarRepaso } from "@/app/acciones";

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
  const suma = (t: string) => (movs.data ?? []).filter((m) => m.tipo === t).reduce((s, m) => s + Number(m.monto), 0);
  const gastoMes = suma("gasto") - suma("reverso");
  const ingresoMes = suma("ingreso");

  return (
    <main className="space-y-6">
      <div>
        <p className="text-sm capitalize text-zinc-500">{fechaCorta(dia)}</p>
        <h1 className="text-2xl font-bold tracking-tight">Tu día</h1>
      </div>

      <section className="grid grid-cols-3 gap-2">
        <Kpi titulo="Hábitos hoy" valor={`${hechosHoy.size}/${listaHabitos.length}`} tono={listaHabitos.length > 0 && hechosHoy.size === listaHabitos.length ? "bien" : undefined} />
        <Kpi titulo="Lecciones hoy" valor={String(deHoy.length)} detalle={repasos.length ? `${repasos.length} repasos` : "sin repasos"} />
        <Kpi titulo="Balance mes" valor={pesos(ingresoMes - gastoMes)} tono={ingresoMes - gastoMes < 0 ? "mal" : "bien"} detalle={`Gastado ${pesos(gastoMes)}`} />
      </section>

      {/* 1. Estudio */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold">📚 Tu lección de hoy</h2>
        {deHoy.length === 0 ? (
          <div className="tarjeta text-sm text-zinc-600">
            Hoy no tienes lección nueva.{" "}
            {siguiente ? <>La próxima es <b>{siguiente.titulo}</b> ({fechaCorta(siguiente.fecha_programada!)}).</> : null}{" "}
            <Link href="/estudio" className="text-marca underline">Ver roadmap</Link>
          </div>
        ) : (
          deHoy.map((l) => <LeccionCard key={l.id} l={l} />)
        )}

        {repasos.length > 0 && (
          <div className="tarjeta space-y-3">
            <h3 className="font-semibold">🔁 Te tocan {repasos.length} repasos</h3>
            <CopiarPrompt texto={promptRepaso(repasos.map((r) => ({ titulo: r.titulo, materia: r.materia.nombre })))} etiqueta="📋 Copiar prompt de repaso" />
            <ul className="divide-y divide-zinc-100 text-sm">
              {repasos.map((r) => (
                <li key={r.id} className="flex items-center gap-2 py-2">
                  <span className="flex-1">{r.materia.icono} {r.titulo}</span>
                  <form action={marcarRepaso} className="flex gap-1">
                    <input type="hidden" name="id" value={r.id} />
                    <button name="resultado" value="bien" className="rounded-lg bg-marca-claro px-2 py-1 text-xs font-semibold text-marca">Lo sé</button>
                    <button name="resultado" value="mal" className="rounded-lg bg-red-50 px-2 py-1 text-xs font-semibold text-red-700">Fallé</button>
                  </form>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 2. Hábitos */}
      <section className="tarjeta">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">✅ Hábitos de hoy</h2>
          <Link href="/habitos" className="text-xs text-marca">Ver mes →</Link>
        </div>
        {listaHabitos.length === 0 ? (
          <p className="text-sm text-zinc-500">Aún no tienes hábitos. <Link href="/habitos" className="text-marca underline">Créalos aquí</Link>.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {listaHabitos.map((h) => {
              const hecho = hechosHoy.has(h.id);
              return (
                <li key={h.id}>
                  <form action={alternarHabito}>
                    <input type="hidden" name="habito_id" value={h.id} />
                    <input type="hidden" name="fecha" value={dia} />
                    <input type="hidden" name="hecho" value={hecho ? "1" : "0"} />
                    <button className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition ${
                      hecho ? "border-marca bg-marca-claro font-medium text-marca" : "border-zinc-200 hover:border-zinc-400"}`}>
                      <span className={`grid size-5 place-items-center rounded-md border text-xs ${hecho ? "border-marca bg-marca text-white" : "border-zinc-300"}`}>{hecho ? "✓" : ""}</span>
                      <span className="flex-1">{h.nombre}</span>
                      <span className="text-[11px] text-zinc-400">{h.categoria}</span>
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 3. Gasto rápido */}
      <section className="tarjeta">
        <h2 className="mb-3 font-semibold">💸 Anotar gasto o ingreso</h2>
        <FormMovimiento />
      </section>
    </main>
  );
}
