import { crearMovimiento, crearSesion, crearMateria } from "@/app/acciones";
import { CATEGORIAS_GASTO, CATEGORIAS_INGRESO, TIPOS_ESTUDIO } from "@/lib/constantes";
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

export function FormSesion({ materias, completo = false }: { materias: { id: string; nombre: string }[]; completo?: boolean }) {
  if (materias.length === 0) return <FormMateria texto="Primero agrega una materia (ej. Inglés):" />;
  return (
    <form action={crearSesion} className="grid grid-cols-2 gap-2">
      <select name="materia_id" required className="campo" aria-label="Materia">
        {materias.map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
      </select>
      <input name="minutos" type="number" min={1} max={1440} required placeholder="Minutos" className="campo" aria-label="Minutos" />
      <select name="tipo" className="campo" defaultValue="Práctica" aria-label="Tipo">
        {TIPOS_ESTUDIO.map((t) => <option key={t}>{t}</option>)}
      </select>
      <input name="fecha" type="date" defaultValue={hoy()} className="campo" aria-label="Fecha" />
      {completo && (
        <>
          <input name="tema" placeholder="Tema / recurso" className="campo col-span-2" aria-label="Tema" />
          <select name="enfoque" className="campo col-span-2" defaultValue="" aria-label="Enfoque">
            <option value="">Enfoque (opcional)</option>
            {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{"★".repeat(n)} {n}</option>)}
          </select>
          <textarea name="aprendi" rows={2} placeholder="¿Qué aprendí?" className="campo col-span-2" aria-label="Qué aprendí" />
          <input name="siguiente_paso" placeholder="Siguiente paso" className="campo col-span-2" aria-label="Siguiente paso" />
        </>
      )}
      <button className="boton col-span-2">Guardar sesión</button>
    </form>
  );
}

export function FormMateria({ texto }: { texto?: string }) {
  return (
    <form action={crearMateria} className="space-y-2">
      {texto && <p className="text-sm text-suave">{texto}</p>}
      <div className="flex gap-2">
        <input name="nombre" required placeholder="Nueva materia" className="campo" aria-label="Nueva materia" />
        <button className="boton shrink-0">Agregar</button>
      </div>
    </form>
  );
}
