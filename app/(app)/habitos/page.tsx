import { requireUser } from "@/lib/supabase/server";
import { diaSemana, hoy, mesValido, rangoMes } from "@/lib/fechas";
import { Kpi, SelectorMes, Titulo } from "@/components/ui";
import { alternarHabito, archivarHabito, crearHabito } from "@/app/acciones";
import { CATEGORIAS_HABITO } from "@/lib/constantes";

export default async function Habitos(props: PageProps<"/habitos">) {
  const mes = mesValido((await props.searchParams).mes);
  const { desde, hasta, dias } = rangoMes(mes);
  const { supabase } = await requireUser();
  const [habitos, registros] = await Promise.all([
    supabase.from("habitos").select("id, nombre, categoria").eq("activo", true).order("orden"),
    supabase.from("registros_habito").select("habito_id, fecha").gte("fecha", desde).lt("fecha", hasta),
  ]);

  const lista = habitos.data ?? [];
  const hechos = new Set((registros.data ?? []).map((r) => `${r.habito_id}|${r.fecha}`));
  const diaHoy = hoy();
  // Días transcurridos del mes (para que el % no castigue días futuros).
  const transcurridos = diaHoy < desde ? 0 : diaHoy >= hasta ? dias : Number(diaHoy.slice(8));
  const numeros = Array.from({ length: dias }, (_, i) => i + 1);
  const total = registros.data?.length ?? 0;
  const posibles = lista.length * transcurridos;

  return (
    <main className="space-y-5">
      <Titulo accion={<SelectorMes mes={mes} ruta="/habitos" />}>Hábitos</Titulo>

      <section className="grid grid-cols-3 gap-2">
        <Kpi titulo="Hábitos" valor={String(lista.length)} />
        <Kpi titulo="Completados" valor={String(total)} />
        <Kpi titulo="Cumplimiento" valor={posibles ? `${Math.round((total / posibles) * 100)}%` : "—"} detalle="de los días transcurridos" />
      </section>

      <section className="tarjeta overflow-x-auto p-0">
        {lista.length === 0 ? (
          <p className="p-4 text-sm text-zinc-500">Agrega tu primer hábito abajo.</p>
        ) : (
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-marca text-white">
                <th className="sticky left-0 z-[1] bg-marca px-3 py-2 text-left font-semibold">Hábito</th>
                {numeros.map((d) => (
                  <th key={d} className="min-w-7 px-0.5 py-1 font-medium">
                    <div>{d}</div><div className="text-[9px] font-normal opacity-75">{diaSemana(mes, d)}</div>
                  </th>
                ))}
                <th className="px-2 font-semibold">%</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((h) => {
                const cuenta = numeros.filter((d) => hechos.has(`${h.id}|${mes}-${String(d).padStart(2, "0")}`)).length;
                return (
                  <tr key={h.id} className="border-b border-zinc-100 even:bg-marca-claro/40">
                    <td className="sticky left-0 z-[1] bg-white px-3 py-1.5 font-medium whitespace-nowrap">{h.nombre}</td>
                    {numeros.map((d) => {
                      const f = `${mes}-${String(d).padStart(2, "0")}`;
                      const hecho = hechos.has(`${h.id}|${f}`);
                      const futuro = f > diaHoy;
                      return (
                        <td key={d} className="p-0.5 text-center">
                          <form action={alternarHabito}>
                            <input type="hidden" name="habito_id" value={h.id} />
                            <input type="hidden" name="fecha" value={f} />
                            <input type="hidden" name="hecho" value={hecho ? "1" : "0"} />
                            <button disabled={futuro} aria-label={`${h.nombre} día ${d}`}
                              className={`size-6 rounded border text-[11px] ${hecho ? "border-marca bg-marca text-white" : "border-zinc-300 bg-white hover:border-marca"} ${f === diaHoy ? "ring-2 ring-amber-400" : ""} disabled:opacity-30`}>
                              {hecho ? "✓" : ""}
                            </button>
                          </form>
                        </td>
                      );
                    })}
                    <td className="px-2 text-center tabular-nums">{transcurridos ? Math.round((cuenta / transcurridos) * 100) : 0}%</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="tarjeta">
          <h2 className="mb-3 font-semibold">Nuevo hábito</h2>
          <form action={crearHabito} className="grid grid-cols-2 gap-2">
            <input name="nombre" required placeholder="Ej. Skincare mañana" className="campo col-span-2" aria-label="Nombre" />
            <select name="categoria" className="campo" aria-label="Categoría">{CATEGORIAS_HABITO.map((c) => <option key={c}>{c}</option>)}</select>
            <button className="boton">Agregar</button>
          </form>
        </section>
        {lista.length > 0 && (
          <section className="tarjeta">
            <h2 className="mb-2 font-semibold">Mis hábitos</h2>
            <ul className="divide-y divide-zinc-100 text-sm">
              {lista.map((h) => (
                <li key={h.id} className="flex items-center justify-between py-1.5">
                  <span>{h.nombre} <span className="text-xs text-zinc-400">· {h.categoria}</span></span>
                  <form action={archivarHabito}>
                    <input type="hidden" name="id" value={h.id} />
                    <button className="text-xs text-zinc-400 hover:text-red-600">Archivar</button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
