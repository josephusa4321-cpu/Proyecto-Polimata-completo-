"use client";
import { useActionState, useMemo, useState } from "react";
import { crearArbol, poblarArbol } from "@/app/acciones";
import { PROMPT_ESQUEMA, leerEsquema } from "@/lib/universo";
import { CopiarPrompt } from "./CopiarPrompt";

const EJEMPLO = `# Inglés para trabajar
> Hablar con fluidez en reuniones y entrevistas.
## Bases :: Lo mínimo para entender y hacerse entender.
- Pronunciación :: Sonidos que no existen en español.
  - Vocales cortas y largas
  - La TH
- Tiempos verbales :: Presente, pasado y futuro sin enredos.
  - Presente perfecto
- ⚔️ Reto :: Grabarte 2 minutos presentándote.
## Conversación
- Reuniones de trabajo
- Entrevistas`;

type Props = { modo: "crear"; ramas: { id: string; titulo: string }[] } | { modo: "poblar"; arbolId: string };

export function NuevoArbol(props: Props) {
  const [esquema, setEsquema] = useState("");
  const [estado, accion, pendiente] = useActionState<{ error?: string } | undefined, FormData>(props.modo === "crear" ? crearArbol : poblarArbol, undefined);
  const lectura = useMemo(() => leerEsquema(esquema), [esquema]);
  const cuenta = (t: string) => lectura.nodos.filter((n) => n.tipo === t).length;

  return (
    <div className="space-y-5">
      <section className="tarjeta flex gap-3">
        <span className="cifra grid size-7 shrink-0 place-items-center rounded-full bg-oro text-xs text-white">1</span>
        <div className="flex-1 space-y-3">
          <p className="text-sm text-texto">Copia este prompt y pégalo en tu IA junto con la hoja de ruta <span className="text-tenue">(el link, una foto o la lista)</span>.</p>
          <CopiarPrompt texto={PROMPT_ESQUEMA} etiqueta="Copiar prompt para convertir la hoja de ruta" />
        </div>
      </section>

      <form action={accion} className="tarjeta flex gap-3">
        <span className="cifra grid size-7 shrink-0 place-items-center rounded-full bg-oro text-xs text-white">2</span>
        <div className="flex-1 space-y-3">
          <p className="text-sm text-texto">Pega aquí lo que te devolvió. <button type="button" onClick={() => setEsquema(EJEMPLO)} className="text-oro underline-offset-4 hover:underline">Ver un ejemplo</button></p>
          {props.modo === "poblar" && <input type="hidden" name="arbol_id" value={props.arbolId} />}
          <textarea name="esquema" value={esquema} onChange={(e) => setEsquema(e.target.value)} rows={14}
            placeholder={"# Título\n## Rama principal\n- Tema :: descripción\n  - Subtema"} className="campo cifra text-xs leading-relaxed" aria-label="Esquema del árbol" />
          {props.modo === "crear" && (
            <div className="grid gap-2 sm:grid-cols-[1fr_5rem]">
              <select name="padre_id" required defaultValue="" className="campo" aria-label="Rama donde va el árbol">
                <option value="" disabled>¿En qué rama de tu universo va?</option>
                {props.ramas.map((r) => <option key={r.id} value={r.id}>{r.titulo}</option>)}
              </select>
              <input name="icono" placeholder="🌱" maxLength={4} className="campo text-center" aria-label="Ícono" />
              <input name="titulo" placeholder={lectura.titulo ?? "Título (si el esquema no lo trae)"} className="campo sm:col-span-2" aria-label="Título" />
            </div>
          )}
          <input name="fuente" placeholder="Link de la hoja de ruta (opcional)" className="campo" aria-label="Fuente" />
          {lectura.nodos.length > 0 && (
            <p className="rounded-xl bg-panel-2 px-3 py-2 text-xs text-suave">
              Entendí <b className="text-texto">{cuenta("seccion")} ramas</b>, <b className="text-texto">{cuenta("tema")} temas</b> y <b className="text-texto">{cuenta("reto")} retos</b>.
            </p>
          )}
          {estado?.error && <p className="text-sm text-coral">{estado.error}</p>}
          <button className="boton w-full py-3" disabled={pendiente || lectura.nodos.length === 0}>{pendiente ? "Creando…" : props.modo === "crear" ? "🌳 Crear árbol" : "🌱 Hacer crecer el árbol"}</button>
        </div>
      </form>
    </div>
  );
}
