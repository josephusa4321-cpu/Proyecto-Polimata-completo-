import { crearMovimiento } from "@/app/acciones";
import { CATEGORIAS_GASTO, CATEGORIAS_INGRESO } from "@/lib/constantes";
import { hoy } from "@/lib/fechas";

const TIPOS = [
  { valor: "gasto", texto: "Gasto", clase: "peer-checked:bg-coral peer-checked:text-tinta" },
  { valor: "ingreso", texto: "Ingreso", clase: "peer-checked:bg-menta peer-checked:text-tinta" },
  { valor: "transferencia", texto: "Transfer.", clase: "peer-checked:bg-cielo peer-checked:text-tinta" },
  { valor: "reverso", texto: "Reverso", clase: "peer-checked:bg-panel-3 peer-checked:text-texto" },
];

export function FormMovimiento({ completo = false }: { completo?: boolean }) {
  return (
    <form action={crearMovimiento} className="space-y-3">
      <fieldset className="grid grid-cols-4 gap-1 rounded-full border border-linea bg-panel-2 p-1">
        <legend className="sr-only">Tipo</legend>
        {TIPOS.map((t) => (
          <label key={t.valor} className="cursor-pointer">
            <input type="radio" name="tipo" value={t.valor} defaultChecked={t.valor === "gasto"} className="peer sr-only" />
            <span className={`block rounded-full py-1.5 text-center text-xs font-semibold text-suave transition ${t.clase}`}>{t.texto}</span>
          </label>
        ))}
      </fieldset>

      <label className="flex items-baseline gap-2 rounded-2xl border border-linea bg-panel-2 px-4 py-3 focus-within:border-oro/60">
        <span className="cifra text-2xl text-tenue">$</span>
        <input name="monto" inputMode="numeric" required placeholder="0" aria-label="Monto"
          className="cifra w-full bg-transparent text-3xl font-medium text-texto outline-none placeholder:text-tenue" />
        <span className="text-xs text-tenue">COP</span>
      </label>

      <input name="concepto" required placeholder="¿En qué? (ej. Almuerzo)" className="campo" aria-label="Concepto" />
      <div className="grid grid-cols-2 gap-2">
        <select name="categoria" className="campo" aria-label="Categoría" defaultValue="Alimentación">
          <optgroup label="Gastos">{CATEGORIAS_GASTO.map((c) => <option key={c}>{c}</option>)}</optgroup>
          <optgroup label="Ingresos">{CATEGORIAS_INGRESO.map((c) => <option key={c}>{c}</option>)}</optgroup>
        </select>
        <input name="fecha" type="date" defaultValue={hoy()} className="campo" aria-label="Fecha" />
      </div>
      {completo && (
        <div className="grid grid-cols-2 gap-2">
          <input name="subcategoria" placeholder="Subcategoría" className="campo" aria-label="Subcategoría" />
          <input name="comentario" placeholder="Comentario" className="campo" aria-label="Comentario" />
        </div>
      )}
      <button className="boton w-full py-3">Guardar movimiento</button>
    </form>
  );
}
