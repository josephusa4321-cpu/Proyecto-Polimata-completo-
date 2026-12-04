"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, requireUser } from "@/lib/supabase/server";
import { hoy, sumarDias } from "@/lib/fechas";
import { leerMonto, leerMovimientos, llaveMov } from "@/lib/importar";
import { leerEsquema, type NodoEsquema } from "@/lib/universo";
import { agendar, calificarExamen, comoExamen, comoFicha, esNota, estadoTrasNota, leerFicha, type Agenda, type DetalleTema, type Fallo, type Lectura, type Nota, type Respuesta, type Resultado } from "@/lib/bitacora";

const txt = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opcional = (fd: FormData, k: string) => txt(fd, k) || null;
const fecha = (fd: FormData) => (/^\d{4}-\d{2}-\d{2}$/.test(txt(fd, "fecha")) ? txt(fd, "fecha") : hoy());

function refrescar() {
  revalidatePath("/", "layout");
}

// ---------- Autenticación ----------
export async function entrar(_: unknown, fd: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: txt(fd, "email"), password: txt(fd, "password") });
  if (error) return { error: "Correo o contraseña incorrectos." };
  redirect("/");
}

export async function registrarse(_: unknown, fd: FormData) {
  const supabase = await createClient();
  const origen = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { data, error } = await supabase.auth.signUp({
    email: txt(fd, "email"),
    password: txt(fd, "password"),
    options: { emailRedirectTo: `${origen}/auth/callback` },
  });
  if (error) return { error: error.message };
  if (data.session) redirect("/");
  return { ok: "Te envié un correo para confirmar la cuenta. Ábrelo y vuelve aquí." };
}

export async function recuperar(_: unknown, fd: FormData) {
  const supabase = await createClient();
  const origen = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const { error } = await supabase.auth.resetPasswordForEmail(txt(fd, "email"), {
    redirectTo: `${origen}/auth/callback?next=/nueva-clave`,
  });
  if (error) return { error: error.message };
  return { ok: "Te envié un correo con un enlace. Ábrelo en este mismo navegador para poner tu nueva contraseña." };
}

export async function cambiarClave(_: unknown, fd: FormData) {
  const clave = txt(fd, "password");
  if (clave.length < 8) return { error: "Usa mínimo 8 caracteres." };
  if (clave !== txt(fd, "confirmar")) return { error: "Las dos contraseñas no coinciden." };
  const { supabase } = await requireUser();
  const { error } = await supabase.auth.updateUser({ password: clave });
  if (error) return { error: error.message };
  redirect("/");
}

export async function salir() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// ---------- Finanzas ----------
export async function crearMovimiento(fd: FormData) {
  const { supabase } = await requireUser();
  const tipo = ["ingreso", "transferencia", "reverso"].includes(txt(fd, "tipo")) ? txt(fd, "tipo") : "gasto";
  const monto = Number(txt(fd, "monto").replace(/[^\d]/g, ""));
  const concepto = txt(fd, "concepto");
  if (!concepto || !(monto > 0)) return;
  await supabase.from("movimientos").insert({
    tipo, concepto, monto, fecha: fecha(fd),
    categoria: txt(fd, "categoria") || "Otros",
    subcategoria: opcional(fd, "subcategoria"),
    comentario: opcional(fd, "comentario"),
  });
  refrescar();
}

export async function borrarMovimiento(fd: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("movimientos").delete().eq("id", txt(fd, "id"));
  refrescar();
}

const TIPOS_MOV = ["gasto", "ingreso", "transferencia", "reverso"];
const CAMPOS_MOV = ["fecha", "tipo", "concepto", "categoria", "subcategoria", "comentario", "monto"] as const;

/** Edita una celda de la tabla de movimientos. */
export async function editarMovimiento(id: string, campo: string, valor: string) {
  if (!(CAMPOS_MOV as readonly string[]).includes(campo)) return { error: "Campo no editable" };
  const v = valor.trim();
  let dato: string | number | null = v || null;
  if (campo === "monto") {
    dato = leerMonto(v);
    if (!(dato > 0)) return { error: "Monto no válido" };
  }
  if (campo === "fecha" && !/^\d{4}-\d{2}-\d{2}$/.test(v)) return { error: "Fecha no válida" };
  if (campo === "tipo" && !TIPOS_MOV.includes(v)) return { error: "Tipo no válido" };
  if ((campo === "concepto" || campo === "categoria") && !v) return { error: "No puede quedar vacío" };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("movimientos").update({ [campo]: dato }).eq("id", id);
  if (error) return { error: error.message };
  refrescar();
  return { ok: true };
}

/** Guarda los movimientos pegados desde la IA; omite los que ya existen. */
export async function importarMovimientos(_: unknown, fd: FormData) {
  const { supabase } = await requireUser();
  const { movimientos, errores } = leerMovimientos(txt(fd, "texto"));
  if (movimientos.length === 0) return { error: "No encontré movimientos en el texto. Pega el bloque MOVIMIENTOS que te dio la IA." };

  const fechas = movimientos.map((m) => m.fecha).sort();
  const { data: existentes } = await supabase
    .from("movimientos").select("fecha, tipo, monto, concepto")
    .gte("fecha", fechas[0]).lte("fecha", fechas[fechas.length - 1]);
  const vistos = new Set((existentes ?? []).map((m) => llaveMov({ ...m, monto: Number(m.monto) })));

  const nuevos = movimientos.filter((m) => {
    const k = llaveMov(m);
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
  if (nuevos.length) {
    const { error } = await supabase.from("movimientos").insert(nuevos);
    if (error) return { error: error.message };
  }
  refrescar();
  return { ok: { guardados: nuevos.length, repetidos: movimientos.length - nuevos.length, conError: errores.length } };
}

// ---------- Hábitos ----------
export async function crearHabito(fd: FormData) {
  const { supabase } = await requireUser();
  const nombre = txt(fd, "nombre");
  if (!nombre) return;
  const { count } = await supabase.from("habitos").select("id", { count: "exact", head: true });
  await supabase.from("habitos").insert({ nombre, categoria: txt(fd, "categoria") || "Personal", orden: count ?? 0 });
  refrescar();
}

export async function archivarHabito(fd: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("habitos").update({ activo: false }).eq("id", txt(fd, "id"));
  refrescar();
}

/** Marca o desmarca un hábito en una fecha. */
export async function alternarHabito(fd: FormData) {
  const { supabase } = await requireUser();
  const habito_id = txt(fd, "habito_id");
  const f = fecha(fd);
  if (txt(fd, "hecho") === "1") {
    await supabase.from("registros_habito").delete().eq("habito_id", habito_id).eq("fecha", f);
  } else {
    await supabase.from("registros_habito").upsert({ habito_id, fecha: f }, { onConflict: "habito_id,fecha" });
  }
  refrescar();
}

// ---------- Presupuesto ----------
export async function guardarPresupuesto(fd: FormData) {
  const { supabase } = await requireUser();
  const mes = txt(fd, "mes");
  const monto = Number(txt(fd, "monto").replace(/[^\d]/g, ""));
  if (!/^\d{4}-\d{2}$/.test(mes) || !(monto >= 0)) return;
  await supabase.from("presupuestos").upsert({ mes, monto }, { onConflict: "user_id,mes" });
  refrescar();
}

// ---------- Universo de conocimiento ----------
const ESTADOS_NODO = ["pendiente", "aprendiendo", "hecho", "saltado"];
const ahora = () => new Date().toISOString();

/** Inserta los nodos de un esquema bajo un árbol. Los id se generan aquí para enlazar padres e hijos en un solo insert. */
async function insertarEsquema(supabase: Awaited<ReturnType<typeof requireUser>>["supabase"], arbolId: string, nodos: NodoEsquema[], ordenInicial = 0) {
  const ids = nodos.map(() => crypto.randomUUID());
  const filas = nodos.map((n, i) => ({
    id: ids[i], arbol_id: arbolId, padre_id: n.padre === null ? arbolId : ids[n.padre],
    tipo: n.tipo, titulo: n.titulo, descripcion: n.descripcion, orden: ordenInicial + i + 1,
  }));
  for (let i = 0; i < filas.length; i += 400) {
    const { error } = await supabase.from("nodos").insert(filas.slice(i, i + 400));
    if (error) return error.message;
  }
  return null;
}

/** Crea el esqueleto del universo: raíz, 3 ramas y las áreas de Conocimiento. */
export async function crearUniverso() {
  const { supabase } = await requireUser();
  const { count } = await supabase.from("nodos").select("id", { count: "exact", head: true }).eq("tipo", "raiz");
  if (count) return;
  const raiz = crypto.randomUUID();
  const conocimiento = crypto.randomUUID();
  await supabase.from("nodos").insert([
    { id: raiz, tipo: "raiz", titulo: "Mi universo", icono: "🌌" },
    { padre_id: raiz, tipo: "rama", titulo: "Pensamiento", icono: "🧠", color: "#8b5cf6", orden: 1, descripcion: "Cómo se piensa: los tipos de pensamiento del polímata." },
    { id: conocimiento, padre_id: raiz, tipo: "rama", titulo: "Conocimiento", icono: "🔭", color: "#3b7ddd", orden: 2, descripcion: "Cómo funciona el mundo: ciencias naturales y sociales." },
    { padre_id: raiz, tipo: "rama", titulo: "Oficio: IA y Machine Learning", icono: "🤖", color: "#f2582a", orden: 3, descripcion: "Lo que hago: inteligencia artificial y aprendizaje automático." },
    { padre_id: conocimiento, tipo: "area", titulo: "Ciencias naturales", icono: "🌿", color: "#17a05d", orden: 1 },
    { padre_id: conocimiento, tipo: "area", titulo: "Ciencias sociales", icono: "🏛️", color: "#e8a317", orden: 2 },
  ]);
  refrescar();
}

/** Crea un árbol nuevo colgado de una rama o un área, a partir del esquema en texto. */
export async function crearArbol(_: unknown, fd: FormData) {
  const { supabase } = await requireUser();
  const esquema = leerEsquema(txt(fd, "esquema"));
  const titulo = txt(fd, "titulo") || esquema.titulo;
  const padreId = txt(fd, "padre_id");
  if (!padreId) return { error: "Elige en qué rama va el árbol." };
  if (!titulo) return { error: "Ponle un título (o empieza el esquema con «# Título»)." };
  const { data: padre } = await supabase.from("nodos").select("id, tipo, color").eq("id", padreId).maybeSingle();
  if (!padre || !["rama", "area"].includes(padre.tipo)) return { error: "La rama elegida no existe." };
  const { count } = await supabase.from("nodos").select("id", { count: "exact", head: true }).eq("padre_id", padreId);

  const id = crypto.randomUUID();
  const { error } = await supabase.from("nodos").insert({
    id, arbol_id: id, padre_id: padreId, tipo: "arbol", titulo, descripcion: esquema.descripcion,
    icono: opcional(fd, "icono"), color: padre.color, fuente: opcional(fd, "fuente"), orden: (count ?? 0) + 1,
  });
  if (error) return { error: error.message };
  const e2 = await insertarEsquema(supabase, id, esquema.nodos);
  if (e2) {
    await supabase.from("nodos").delete().eq("id", id);
    return { error: e2 };
  }
  refrescar();
  redirect(`/estudio/arbol/${id}`);
}

/** Agrega ramas a un árbol que ya existe (por ejemplo, una «semilla» vacía como Física). */
export async function poblarArbol(_: unknown, fd: FormData) {
  const { supabase } = await requireUser();
  const arbolId = txt(fd, "arbol_id");
  const esquema = leerEsquema(txt(fd, "esquema"));
  if (!esquema.nodos.length) return { error: "No encontré ramas ni temas en el texto." };
  const { data: ultimo } = await supabase.from("nodos").select("orden").eq("arbol_id", arbolId).order("orden", { ascending: false }).limit(1).maybeSingle();
  const e = await insertarEsquema(supabase, arbolId, esquema.nodos, ultimo?.orden ?? 0);
  if (e) return { error: e };
  if (esquema.descripcion) await supabase.from("nodos").update({ descripcion: esquema.descripcion }).eq("id", arbolId).is("descripcion", null);
  const fuente = opcional(fd, "fuente");
  if (fuente) await supabase.from("nodos").update({ fuente }).eq("id", arbolId);
  refrescar();
  redirect(`/estudio/arbol/${arbolId}`);
}

export async function borrarArbol(fd: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("nodos").delete().eq("id", txt(fd, "id")).eq("tipo", "arbol");
  refrescar();
  redirect("/estudio");
}

export async function cambiarEstadoNodo(id: string, estado: string) {
  if (!ESTADOS_NODO.includes(estado)) return { error: "Estado no válido" };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("nodos").update({ estado, actualizado: ahora() }).eq("id", id);
  if (error) return { error: error.message };
  refrescar();
  return { ok: true };
}

type Cliente = Awaited<ReturnType<typeof requireUser>>["supabase"];
const fallo = (error: string): Fallo => ({ ok: false, error });

/** Lo pesado de un tema se trae solo al abrirlo: notas, ficha, examen, agenda y últimos repasos. */
export async function detalleNodo(id: string): Promise<DetalleTema | null> {
  const { supabase } = await requireUser();
  const [{ data: n }, { data: repasos }] = await Promise.all([
    supabase.from("nodos").select("descripcion, notas, fuente, ficha, examen, ficha_en, repaso_nivel, repaso_proximo").eq("id", id).maybeSingle(),
    supabase.from("repasos").select("tipo, nota, respuesta, puntaje, total, falsas, created_at").eq("nodo_id", id).order("created_at", { ascending: false }).limit(20),
  ]);
  if (!n) return null;
  const lista = repasos ?? [];
  return {
    descripcion: n.descripcion as string | null,
    notas: n.notas as string | null,
    fuente: n.fuente as string | null,
    ficha: comoFicha(n.ficha),
    examen: comoExamen(n.examen),
    fichaEn: n.ficha_en as string | null,
    nivel: Number(n.repaso_nivel) || 0,
    proximo: n.repaso_proximo as string | null,
    ultimoRecordar: lista.find((r) => r.tipo === "recordar") ?? null,
    ultimoExamen: lista.find((r) => r.tipo === "examen") ?? null,
  };
}

export async function guardarNotasNodo(id: string, notas: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("nodos").update({ notas: notas.trim() || null, actualizado: ahora() }).eq("id", id);
  return error ? { error: error.message } : { ok: true };
}

/** Guarda lo que pegaste de la IA: la ficha (con su examen) o solo un examen nuevo. Se vuelve a leer aquí. */
export async function guardarFicha(id: string, texto: string): Promise<{ ok: true; estado: string; modo: Lectura["modo"]; preguntas: number } | Fallo> {
  const lectura = leerFicha(String(texto ?? "").slice(0, 250000));
  if (lectura.faltan.length) return fallo(lectura.faltan[0]);
  const { supabase } = await requireUser();
  const { data: nodo } = await supabase.from("nodos").select("estado, ficha, repaso_proximo").eq("id", id).maybeSingle();
  if (!nodo) return fallo("No encontré el tema.");
  let estado = nodo.estado as string;
  const cambios: Record<string, unknown> = { actualizado: ahora() };
  if (lectura.modo === "ficha") {
    cambios.ficha = lectura.ficha;
    cambios.ficha_en = ahora();
    if (estado === "pendiente" || estado === "saltado") {
      estado = "aprendiendo";
      cambios.estado = estado;
    }
    // El primer repaso (el examen) queda para mañana.
    if (!nodo.repaso_proximo) {
      cambios.repaso_nivel = 0;
      cambios.repaso_proximo = sumarDias(hoy(), 1);
    }
  } else if (!comoFicha(nodo.ficha)) {
    return fallo("Este tema todavía no tiene ficha. Pega primero la ficha completa.");
  }
  if (lectura.preguntas.length) cambios.examen = { preguntas: lectura.preguntas, pendientes: [], intentos: 0, creado: ahora() };
  const { error } = await supabase.from("nodos").update(cambios).eq("id", id);
  if (error) return fallo(error.message);
  refrescar();
  return { ok: true, estado, modo: lectura.modo, preguntas: lectura.preguntas.length };
}

/** Agenda el próximo repaso según la nota y actualiza el estado del tema. */
async function agendarRepaso(supabase: Cliente, id: string, nodo: { estado: string; repaso_nivel: number }, nota: Nota, extra: Record<string, unknown> = {}): Promise<Agenda | Fallo> {
  const { nivel, dias } = agendar(Number(nodo.repaso_nivel) || 0, nota);
  const proximo = sumarDias(hoy(), dias);
  const estado = estadoTrasNota(nota, nodo.estado);
  const { error } = await supabase.from("nodos")
    .update({ repaso_nivel: nivel, repaso_proximo: proximo, repaso_ultimo: ahora(), estado, actualizado: ahora(), ...extra })
    .eq("id", id);
  return error ? fallo(error.message) : { ok: true, nota, nivel, proximo, estado };
}

/** Repaso a ciegas: guarda lo que escribiste sin mirar, tu nota y el próximo repaso. */
export async function calificarRecordar(id: string, nota: string, respuesta: string): Promise<Agenda | Fallo> {
  if (!esNota(nota)) return fallo("Nota no válida");
  const { supabase } = await requireUser();
  const { data: nodo } = await supabase.from("nodos").select("estado, repaso_nivel").eq("id", id).maybeSingle();
  if (!nodo) return fallo("No encontré el tema.");
  const agenda = await agendarRepaso(supabase, id, nodo, nota);
  if (!agenda.ok) return agenda;
  const { error } = await supabase.from("repasos").insert({ nodo_id: id, tipo: "recordar", nota, respuesta: String(respuesta ?? "").trim().slice(0, 4000) || null });
  if (error) return fallo(error.message);
  refrescar();
  return agenda;
}

const CONFIANZAS = ["seguro", "dudo", "adivino"];
const PROPIAS = ["bien", "medias", "mal"];

/** Califica el examen contra las respuestas guardadas (no contra lo que diga el navegador) y agenda el repaso. */
export async function guardarExamen(id: string, respuestas: Respuesta[]): Promise<(Agenda & { resultado: Resultado }) | Fallo> {
  const { supabase } = await requireUser();
  const { data: nodo } = await supabase.from("nodos").select("estado, repaso_nivel, examen").eq("id", id).maybeSingle();
  const examen = comoExamen(nodo?.examen);
  if (!nodo || !examen) return fallo("Este tema no tiene examen.");
  const limpias: Respuesta[] = (Array.isArray(respuestas) ? respuestas : []).slice(0, 300).map((r) => ({
    n: Number(r?.n) || 0,
    elegida: typeof r?.elegida === "string" ? r.elegida.slice(0, 1).toUpperCase() : undefined,
    confianza: CONFIANZAS.includes(String(r?.confianza)) ? r.confianza : undefined,
    propia: PROPIAS.includes(String(r?.propia)) ? r.propia : undefined,
    texto: typeof r?.texto === "string" ? r.texto.trim().slice(0, 2000) || undefined : undefined,
  }));
  const resultado = calificarExamen(examen.preguntas, limpias);
  const agenda = await agendarRepaso(supabase, id, nodo, resultado.nota, {
    examen: { ...examen, pendientes: resultado.pendientes, intentos: examen.intentos + 1 },
  });
  if (!agenda.ok) return agenda;
  const { error } = await supabase.from("repasos").insert({
    nodo_id: id, tipo: "examen", nota: resultado.nota, puntaje: resultado.puntaje, total: resultado.total,
    falsas: resultado.falsas.length, detalle: limpias,
  });
  if (error) return fallo(error.message);
  refrescar();
  return { ...agenda, resultado };
}
