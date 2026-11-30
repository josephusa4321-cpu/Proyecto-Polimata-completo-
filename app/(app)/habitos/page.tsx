import { requireUser } from "@/lib/supabase/server";
import { diaSemana, hoy, mesValido, rangoMes } from "@/lib/fechas";
import { Anillo, Kpi, SelectorMes, Titulo, Vacio } from "@/components/ui";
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
  const pct = posibles ? Math.round((total / posibles) * 100) : 0;

  return (
    <main className="entrada space-y-8">
      <Titulo kicker="Hábitos" accion={<SelectorMes mes={mes} ruta="/habitos" />}>Constancia</Titulo>

      <section className="flex items-center gap-5 rounded-[2rem] border border-linea bg-gradient-to-br from-panel-2 to-tinta p-5">
        <Anillo pct={pct} tam={92} grosor={7}><span className="cifra text-xl text-texto">{pct}%</span></Anillo>
        <div className="grid flex-1 grid-cols-2 gap-2">
          <Kpi titulo="Marcados" valor={String(total)} tono="oro" />
          <Kpi titulo="Hábitos" valor={String(lista.length)} detalle={`${transcurridos} días`} />
        </div>
      </section>

      <section className="overflow-hidden rounded-3xl border border-linea bg-panel/60">
        {lista.length === 0 ? (
          <div className="p-4"><Vacio>Agrega tu primer hábito abajo.</Vacio></div>
        ) : (
          <div className="overflow-x-auto [scrollbar-width:thin]">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="text-tenue">
                  <th className="sticky left-0 z-[2] bg-panel px-3 py-2.5 text-left text-[10px] font-semibold uppercase tracking-[0.14em]">Hábito</th>
                  {numeros.map((d) => {
                    const f = `${mes}-${String(d).padStart(2, "0")}`;
                    return (
                      <th key={d} className={`min-w-7 px-0.5 py-2 font-normal ${f === diaHoy ? "text-oro" : ""}`}>
                        <div className="cifra text-[11px]">{d}</div>
                        <div className="text-[9px] uppercase opacity-70">{diaSemana(mes, d)}</div>
                      </th>
                    );
                  })}
                  <th className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em]">%</th>
                </tr>
              </thead>
              <tbody>
                {lista.map((h) => {
                  const cuenta = numeros.filter((d) => hechos.has(`${h.id}|${mes}-${String(d).padStart(2, "0")}`)).length;
                  const p = transcurridos ? Math.round((cuenta / transcurridos) * 100) : 0;
                  return (
                    <tr key={h.id} className="border-t border-linea">
                      <td className="sticky left-0 z-[1] whitespace-nowrap bg-panel px-3 py-1.5 text-[13px] text-texto">{h.nombre}</td>
                      {numeros.map((d) => {
                        const f = `${mes}-${String(d).padStart(2, "0")}`;
                        const hecho = hechos.has(`${h.id}|${f}`);
                        const futuro = f > diaHoy;
                        return (
                          <td key={d} className={`p-0.5 text-center ${f === diaHoy ? "bg-oro/[0.06]" : ""}`}>
                            <form action={alternarHabito}>
                              <input type="hidden" name="habito_id" value={h.id} />
                              <input type="hidden" name="fecha" value={f} />
                              <input type="hidden" name="hecho" value={hecho ? "1" : "0"} />
                              <button disabled={futuro} aria-label={`${h.nombre} día ${d}`}
                                className={`size-6 rounded-lg text-[10px] transition ${hecho ? "bg-oro text-tinta shadow-[0_0_12px_-2px_rgb(242_88_42/0.6)]" : "bg-panel-3/60 hover:bg-panel-3"} disabled:opacity-20`}>
                                {hecho ? "✓" : ""}
                              </button>
                            </form>
                          </td>
                        );
                      })}
                      <td className={`cifra px-3 text-center ${p >= 70 ? "text-menta" : p >= 40 ? "text-oro" : "text-tenue"}`}>{p}%</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="tarjeta">
          <h2 className="display mb-4 text-xl text-texto">Nuevo hábito</h2>
          <form action={crearHabito} className="space-y-2">
            <input name="nombre" required placeholder="Ej. Skincare mañana" className="campo" aria-label="Nombre" />
            <div className="flex gap-2">
              <select name="categoria" className="campo" aria-label="Categoría">{CATEGORIAS_HABITO.map((c) => <option key={c}>{c}</option>)}</select>
              <button className="boton shrink-0">Agregar</button>
            </div>
          </form>
        </section>
        {lista.length > 0 && (
          <section className="tarjeta">
            <h2 className="display mb-3 text-xl text-texto">Mis hábitos</h2>
            <ul className="divide-y divide-linea text-sm">
              {lista.map((h) => (
                <li key={h.id} className="flex items-center justify-between py-2">
                  <span className="text-texto">{h.nombre} <span className="text-xs text-tenue">· {h.categoria}</span></span>
                  <form action={archivarHabito}>
                    <input type="hidden" name="id" value={h.id} />
                    <button className="text-xs text-tenue hover:text-coral">Archivar</button>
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
