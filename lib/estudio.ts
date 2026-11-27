import type { SupabaseClient } from "@supabase/supabase-js";
import { promptLeccion, tarjetaLeccion } from "./prompt";
import { proximoRepaso } from "./repaso";

export type Leccion = {
  id: string;
  materia_id: string;
  numero: number;
  fase: string;
  tipo: string;
  titulo: string;
  sabias_que: string | null;
  debe_quedar_claro: string | null;
  fecha_programada: string | null;
  estado: string;
  puntaje: number | null;
  fecha_hecha: string | null;
  repasos: number;
  ultimo_repaso: string | null;
  registro: string | null;
};

export type Materia = { id: string; nombre: string; icono: string | null; orden: number; categoria: string | null };

export type LeccionLista = Leccion & {
  materia: Materia;
  proximo: string | null;
  prompt: string;
  tarjeta: string;
};

/** Carga materias y lecciones, y arma el prompt de cada lección. */
export async function cargarEstudio(supabase: SupabaseClient) {
  const [m, l] = await Promise.all([
    supabase.from("materias").select("id, nombre, icono, orden, categoria").eq("activa", true).order("orden"),
    supabase.from("lecciones").select("*").order("numero"),
  ]);
  const materias = (m.data ?? []) as Materia[];
  const lecciones = (l.data ?? []) as Leccion[];
  const porMateria = new Map<string, Leccion[]>();
  for (const x of lecciones) porMateria.set(x.materia_id, [...(porMateria.get(x.materia_id) ?? []), x]);

  const lista: LeccionLista[] = lecciones
    .filter((x) => materias.some((mm) => mm.id === x.materia_id))
    .map((x) => {
      const materia = materias.find((mm) => mm.id === x.materia_id)!;
      const hermanas = porMateria.get(x.materia_id) ?? [];
      const normales = hermanas.filter((h) => h.tipo !== "jefe" && h.fase === x.fase);
      const titulos = normales.map((h) => h.titulo);
      return {
        ...x,
        materia,
        proximo: proximoRepaso(x),
        prompt: promptLeccion(x, materia.nombre, normales.length, titulos),
        tarjeta: tarjetaLeccion(x, materia.nombre, normales.length, titulos),
      };
    });

  const avance = materias.map((mm) => {
    const ls = porMateria.get(mm.id) ?? [];
    const hechas = ls.filter((x) => x.estado !== "pendiente").length;
    return { ...mm, total: ls.length, hechas, pct: ls.length ? Math.round((hechas / ls.length) * 100) : 0 };
  });

  return { materias, lecciones: lista, avance };
}
