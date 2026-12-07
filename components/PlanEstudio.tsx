import { planArbol } from "@/app/acciones";
import { MAX_ACTIVOS, activos, type ArbolPlan } from "@/lib/plan";

type Suelto = { id: string; titulo: string; icono: string | null; rama: string };

/**
 * «Mi plan»: la fila de árboles que la app estudia por ti. Los 3 primeros con temas pendientes
 * rotan día a día; los demás esperan. Todo lo que no está en la fila queda en pausa.
 */
export function PlanEstudio({ fila, fuera }: { fila: ArbolPlan[]; fuera: Suelto[] }) {
  const enJuego = new Set(activos(fila).map((a) => a.id));
  const Boton = ({ id, op, texto, nombre, apagado }: { id: string; op: string; texto: string; nombre: string; apagado?: boolean }) => (
    <form action={planArbol}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="op" value={op} />
      <button disabled={apagado} aria-label={nombre} title={nombre}
        className="grid size-9 place-items-center rounded-full text-sm text-suave transition hover:bg-panel-2 hover:text-texto disabled:opacity-25">{texto}</button>
    </form>
  );
  const ramas = [...new Set(fuera.map((a) => a.rama))];

  return (
    <section id="plan" className="tarjeta scroll-mt-6">
      <h2 className="display text-xl text-texto">🗓️ Mi plan</h2>
      <p className="mt-1 text-sm text-suave">
        Elige una vez qué árboles estudiar. La app rota entre los {MAX_ACTIVOS} primeros y cada día te da <b className="text-texto">un solo tema</b>. Los demás quedan en pausa.
      </p>
      {fila.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-panel-2 px-3.5 py-3 text-sm text-suave">Tu plan está vacío. Agrega {MAX_ACTIVOS} árboles para empezar.</p>
      ) : (
        <ol className="mt-3 space-y-1.5">
          {fila.map((a, i) => {
            const estado = a.pendientes === 0 ? "Terminado" : enJuego.has(a.id) ? "Activo" : "En fila";
            return (
              <li key={a.id} className={`flex items-center gap-2 rounded-2xl px-3 py-2 ${estado === "Activo" ? "bg-oro/10" : "bg-panel-2"}`}>
                <span className="w-6 text-center" aria-hidden>{a.icono ?? "🌱"}</span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-sm font-medium leading-snug text-texto">{a.titulo}</span>
                  <span className={`block text-[11px] ${estado === "Activo" ? "font-semibold text-oro" : "text-tenue"}`}>
                    {estado}{a.pendientes > 0 && ` · faltan ${a.pendientes}`}
                  </span>
                </span>
                <Boton id={a.id} op="subir" texto="↑" nombre={`Subir ${a.titulo}`} apagado={i === 0} />
                <Boton id={a.id} op="bajar" texto="↓" nombre={`Bajar ${a.titulo}`} apagado={i === fila.length - 1} />
                <Boton id={a.id} op="quitar" texto="✕" nombre={`Quitar ${a.titulo} del plan`} />
              </li>
            );
          })}
        </ol>
      )}
      {fuera.length > 0 && (
        <form action={planArbol} className="mt-3 flex gap-2">
          <input type="hidden" name="op" value="agregar" />
          <select name="id" required defaultValue="" className="campo min-w-0 flex-1" aria-label="Árbol para agregar al plan">
            <option value="" disabled>Agregar un árbol…</option>
            {ramas.map((r) => (
              <optgroup key={r} label={r}>
                {fuera.filter((a) => a.rama === r).map((a) => <option key={a.id} value={a.id}>{a.icono ?? "🌱"} {a.titulo}</option>)}
              </optgroup>
            ))}
          </select>
          <button className="boton shrink-0">Agregar</button>
        </form>
      )}
    </section>
  );
}
