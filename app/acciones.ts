"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, requireUser } from "@/lib/supabase/server";
import { hoy } from "@/lib/fechas";
import { leerMonto, leerMovimientos, llaveMov } from "@/lib/importar";
import { COLUMNAS_CONEXION, leerEsquema, type NodoEsquema } from "@/lib/universo";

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

/** Cambia el estado de muchos nodos a la vez (por ejemplo, «ya estudié toda esta rama»). */
export async function cambiarEstadoVarios(ids: string[], estado: string) {
  if (!ESTADOS_NODO.includes(estado)) return { error: "Estado no válido" };
  const { supabase } = await requireUser();
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await supabase.from("nodos").update({ estado, actualizado: ahora() }).in("id", ids.slice(i, i + 200)).in("tipo", ["seccion", "tema", "reto"]);
    if (error) return { error: error.message };
  }
  refrescar();
  return { ok: true };
}

/** Lo pesado de un nodo (descripción, notas, recursos) se trae solo al abrirlo. */
export async function detalleNodo(id: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("nodos").select("descripcion, notas, recursos, fuente").eq("id", id).maybeSingle();
  return data;
}

export async function guardarNotasNodo(id: string, notas: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("nodos").update({ notas: notas.trim() || null, actualizado: ahora() }).eq("id", id);
  return error ? { error: error.message } : { ok: true };
}

export async function guardarRecursosNodo(id: string, recursos: { titulo: string; url: string }[]) {
  const limpios = recursos
    .map((r) => ({ titulo: String(r.titulo ?? "").trim().slice(0, 200), url: String(r.url ?? "").trim() }))
    .filter((r) => /^https?:\/\/\S+$/i.test(r.url))
    .slice(0, 30)
    .map((r) => ({ ...r, titulo: r.titulo || r.url }));
  const { supabase } = await requireUser();
  const { error } = await supabase.from("nodos").update({ recursos: limpios }).eq("id", id);
  return error ? { error: error.message } : { ok: true, recursos: limpios };
}

/** Busca nodos de todo el universo por título (para conectar áreas). */
export async function buscarNodos(q: string) {
  const texto = q.trim().replace(/[%_,()]/g, " ");
  if (texto.length < 2) return [];
  const { supabase } = await requireUser();
  const { data } = await supabase.from("nodos").select("id, titulo, tipo, arbol_id, icono")
    .ilike("titulo", `%${texto}%`).neq("tipo", "raiz").eq("archivado", false).order("tipo").limit(14);
  const arboles = [...new Set((data ?? []).map((n) => n.arbol_id).filter(Boolean))] as string[];
  const { data: nombres } = arboles.length ? await supabase.from("nodos").select("id, titulo, icono").in("id", arboles) : { data: [] };
  const mapa = new Map((nombres ?? []).map((a) => [a.id, `${a.icono ?? ""} ${a.titulo}`.trim()]));
  return (data ?? []).map((n) => ({ ...n, arbol: n.arbol_id ? mapa.get(n.arbol_id) ?? null : null }));
}

export async function crearConexion(desde: string, hacia: string, tipo: string, fuerza: string | null, nota: string) {
  if (desde === hacia) return { error: "Un nodo no se puede conectar consigo mismo." };
  if (!["prerequisito", "relacion"].includes(tipo)) return { error: "Tipo no válido" };
  if (fuerza && !["critico", "alto", "medio"].includes(fuerza)) return { error: "Fuerza no válida" };
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("conexiones")
    .insert({ desde_id: desde, hacia_id: hacia, tipo, fuerza: fuerza || null, nota: nota.trim() || null })
    .select("id").single();
  if (error) return { error: error.code === "23505" ? "Esa conexión ya existe." : error.message };
  const { data: detalle } = await supabase.from("conexiones_detalle").select(COLUMNAS_CONEXION).eq("id", data.id).single();
  refrescar();
  return { ok: true, conexion: detalle };
}

export async function borrarConexion(id: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("conexiones").delete().eq("id", id);
  refrescar();
  return error ? { error: error.message } : { ok: true };
}
