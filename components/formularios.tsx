import { crearMovimiento, crearSesion, crearMateria } from "@/app/acciones";
import { CATEGORIAS_GASTO, CATEGORIAS_INGRESO, TIPOS_ESTUDIO } from "@/lib/constantes";
import { hoy } from "@/lib/fechas";

export function FormMovimiento({ completo = false }: { completo?: boolean }) {
  return (
    <form action={crearMovimiento} className="grid grid-cols-2 gap-2">
      <select name="tipo" className="campo" defaultValue="gasto" aria-label="Tipo">
        <option value="gasto">Gasto</option>
        <option value="ingreso">Ingreso</option>
        <option value="transferencia">Transferencia</option>
        <option value="reverso">Reverso (devolución)</option>
      </select>
      <input name="monto" inputMode="numeric" required placeholder="Monto (COP)" className="campo" aria-label="Monto" />
      <input name="concepto" required placeholder="¿En qué? (ej. Almuerzo)" className="campo col-span-2" aria-label="Concepto" />
      <select name="categoria" className="campo" aria-label="Categoría" defaultValue="Alimentación">
        <optgroup label="Gastos">{CATEGORIAS_GASTO.map((c) => <option key={c}>{c}</option>)}</optgroup>
        <optgroup label="Ingresos">{CATEGORIAS_INGRESO.map((c) => <option key={c}>{c}</option>)}</optgroup>
      </select>
      <input name="fecha" type="date" defaultValue={hoy()} className="campo" aria-label="Fecha" />
      {completo && (
        <>
          <input name="subcategoria" placeholder="Subcategoría (ej. Capricho)" className="campo" aria-label="Subcategoría" />
          <input name="comentario" placeholder="Comentario" className="campo" aria-label="Comentario" />
        </>
      )}
      <button className="boton col-span-2">Guardar</button>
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
      {texto && <p className="text-sm text-zinc-600">{texto}</p>}
      <div className="flex gap-2">
        <input name="nombre" required placeholder="Nueva materia" className="campo" aria-label="Nueva materia" />
        <button className="boton shrink-0">Agregar</button>
      </div>
    </form>
  );
}
