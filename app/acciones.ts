"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, requireUser } from "@/lib/supabase/server";
import { hoy } from "@/lib/fechas";
import { TIPOS_ESTUDIO } from "@/lib/constantes";
import { leerPuntaje } from "@/lib/repaso";
import { leerMonto, leerMovimientos, llaveMov } from "@/lib/importar";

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

// ---------- Estudio ----------
export async function crearMateria(fd: FormData) {
  const { supabase } = await requireUser();
  const nombre = txt(fd, "nombre");
  if (nombre) await supabase.from("materias").upsert({ nombre, activa: true }, { onConflict: "user_id,nombre" });
  refrescar();
}

export async function crearSesion(fd: FormData) {
  const { supabase } = await requireUser();
  const minutos = Math.round(Number(txt(fd, "minutos")));
  const materia_id = txt(fd, "materia_id");
  if (!materia_id || !(minutos > 0)) return;
  const tipo = (TIPOS_ESTUDIO as readonly string[]).includes(txt(fd, "tipo")) ? txt(fd, "tipo") : "Práctica";
  const enfoque = Number(txt(fd, "enfoque"));
  await supabase.from("sesiones_estudio").insert({
    materia_id, minutos, tipo, fecha: fecha(fd),
    tema: opcional(fd, "tema"),
    enfoque: enfoque >= 1 && enfoque <= 5 ? enfoque : null,
    aprendi: opcional(fd, "aprendi"),
    siguiente_paso: opcional(fd, "siguiente_paso"),
  });
  refrescar();
}

export async function borrarSesion(fd: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("sesiones_estudio").delete().eq("id", txt(fd, "id"));
  refrescar();
}

// ---------- Roadmap de estudio ----------
/** Marca una lección como hecha. Lee el puntaje del registro que pegó (o del número que eligió). */
export async function marcarLeccion(fd: FormData) {
  const { supabase } = await requireUser();
  const registro = txt(fd, "registro");
  const elegido = txt(fd, "puntaje");
  const puntaje = elegido !== "" ? Number(elegido) : leerPuntaje(registro);
  if (puntaje === null || !(puntaje >= 0 && puntaje <= 6)) return;
  await supabase
    .from("lecciones")
    .update({ estado: puntaje >= 5 ? "hecha" : "repasar", puntaje, fecha_hecha: hoy(), registro: registro || null, repasos: 0, ultimo_repaso: null })
    .eq("id", txt(fd, "id"));
  refrescar();
}

/** Registra un repaso: suma 1 y reinicia el reloj. Si salió mal, vuelve a tocar mañana. */
export async function marcarRepaso(fd: FormData) {
  const { supabase } = await requireUser();
  const bien = txt(fd, "resultado") === "bien";
  const { data } = await supabase.from("lecciones").select("repasos").eq("id", txt(fd, "id")).single();
  await supabase
    .from("lecciones")
    .update({
      repasos: bien ? (data?.repasos ?? 0) + 1 : 0,
      ultimo_repaso: hoy(),
      estado: bien ? "hecha" : "repasar",
      ...(bien ? {} : { puntaje: 4 }),
    })
    .eq("id", txt(fd, "id"));
  refrescar();
}

export async function reiniciarLeccion(fd: FormData) {
  const { supabase } = await requireUser();
  await supabase
    .from("lecciones")
    .update({ estado: "pendiente", puntaje: null, fecha_hecha: null, repasos: 0, ultimo_repaso: null })
    .eq("id", txt(fd, "id"));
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
