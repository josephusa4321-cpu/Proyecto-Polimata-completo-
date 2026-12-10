/**
 * «¿Qué hago ahora?»: según el tiempo que tengas, una sola cosa que hacer.
 * Cada lista va en orden de prioridad; «Dame otra» pasa a la siguiente.
 * Sin importaciones, para poder probarlo con `node` directamente.
 */

export type Tiempo = "5" | "15" | "45";
export type Sugerencia = { icono: string; titulo: string; detalle: string; href: string; boton: string };

export type DatosAhora = {
  /** Temas con repaso vencido. */
  porRepasar: number;
  /** El tema a seguir: el que dejaste a medias (sin ficha) o el siguiente de tu ruta. */
  sigue: { id: string; titulo: string; arbolId: string; aMedias: boolean } | null;
  /** Un tema con diagrama para practicar a ciegas. */
  ciego: { id: string; titulo: string } | null;
  /** Días desde el último cuadre de cada cuenta (null: nunca se ha cuadrado). */
  cuentas: { nombre: string; dias: number | null }[];
  /** Días desde el último movimiento anotado (null: nunca). */
  diasSinAnotar: number | null;
  habitosFaltan: number;
};

/** Una cuenta pide cuadre cuando pasa una semana. */
const DIAS_CUADRE = 7;
/** Y los gastos, cuando pasan dos días sin anotar nada. */
const DIAS_ANOTAR = 2;

export function sugerencias(d: DatosAhora): Record<Tiempo, Sugerencia[]> {
  const n = d.porRepasar;
  const tema = d.sigue ? `/estudio/arbol/${d.sigue.arbolId}?n=${d.sigue.id}` : "/estudio";

  const repasoCorto: Sugerencia | null = n
    ? { icono: "🧠", titulo: "Repasa 1 tema", detalle: `${n === 1 ? "Te espera 1" : `Te esperan ${n}`}. Haz solo el primero, sin mirar la ficha.`, href: "/estudio/repasar", boton: "Empezar el repaso" }
    : null;
  const repasos: Sugerencia | null = n
    ? {
        icono: "🧠",
        titulo: n <= 3 ? `Repasa ${n === 1 ? "tu tema" : `tus ${n} temas`}` : `Repasa 3 de tus ${n} temas`,
        detalle: "Recuerda sin mirar y luego revisa. Si se acaba el tiempo, para: los demás esperan.",
        href: "/estudio/repasar",
        boton: "Empezar el repaso",
      }
    : null;
  const ciego: Sugerencia | null = d.ciego
    ? { icono: "🧩", titulo: `Diagrama a ciegas: ${d.ciego.titulo}`, detalle: "Las cajas están vacías y las piezas, revueltas: arrastra cada una a su sitio.", href: `/estudio/ciegas/${d.ciego.id}`, boton: "Practicar" }
    : null;
  const aMedias: Sugerencia | null = d.sigue?.aMedias
    ? { icono: "📋", titulo: `Termina «${d.sigue.titulo}»`, detalle: "Lo dejaste a medias: pega la respuesta de la IA y queda guardado con su examen.", href: tema, boton: "Abrir el tema" }
    : null;
  const nuevo: Sugerencia | null = d.sigue && !d.sigue.aMedias
    ? { icono: "📚", titulo: `Estudia «${d.sigue.titulo}»`, detalle: "Es el siguiente de tu ruta. Copia el prompt, estúdialo con tu IA y pega la ficha.", href: tema, boton: "Empezar" }
    : null;
  const empezar: Sugerencia | null = nuevo
    ? { ...nuevo, titulo: `Empieza «${d.sigue!.titulo}»`, detalle: "Copia el prompt y lee la primera parte con tu IA. Lo terminas en otro rato." }
    : null;

  const cuadrar: Sugerencia[] = d.cuentas
    .filter((c) => c.dias === null || c.dias >= DIAS_CUADRE)
    .sort((a, b) => (b.dias ?? Infinity) - (a.dias ?? Infinity))
    .slice(0, 2)
    .map((c) => ({
      icono: "💳",
      titulo: `Cuadra ${c.nombre}`,
      detalle: `${c.dias === null ? "Nunca la has cuadrado" : `Hace ${c.dias} días que no la cuadras`}. Abre la app del banco y escribe el saldo que ves.`,
      href: "/finanzas",
      boton: "Ir a cuadrar",
    }));
  const anotar: Sugerencia | null =
    d.diasSinAnotar === null || d.diasSinAnotar >= DIAS_ANOTAR
      ? {
          icono: "✍️",
          titulo: "Anota tus gastos",
          detalle: d.diasSinAnotar === null ? "Todavía no has anotado nada. Un pantallazo de Nequi basta." : `Llevas ${d.diasSinAnotar} días sin anotar nada. Un pantallazo de Nequi basta.`,
          href: "/finanzas#pantallazos",
          boton: "Anotar",
        }
      : null;
  const habito: Sugerencia | null = d.habitosFaltan
    ? { icono: "✅", titulo: "Tacha un hábito", detalle: `Te ${d.habitosFaltan === 1 ? "falta 1" : `faltan ${d.habitosFaltan}`} hoy. Haz el más corto.`, href: "#habitos", boton: "Ver mis hábitos" }
    : null;
  const alDia: Sugerencia = { icono: "🌌", titulo: "Vas al día", detalle: "No tienes nada pendiente. Elige un tema nuevo en tu universo.", href: "/estudio", boton: "Abrir mi universo" };

  const lista = (...xs: (Sugerencia | null)[]) => {
    const out = xs.filter((x): x is Sugerencia => !!x);
    return out.length ? out : [alDia];
  };
  return {
    "5": lista(repasoCorto, ...cuadrar, anotar, habito),
    "15": lista(repasos, ciego, aMedias, empezar, ...cuadrar, anotar),
    // Con tiempo de sobra, todos los repasos.
    "45": lista(aMedias ?? nuevo, repasos && { ...repasos, titulo: `Repasa ${n === 1 ? "tu tema" : `tus ${n} temas`}` }, ciego),
  };
}
