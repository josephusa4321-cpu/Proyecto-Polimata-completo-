"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, requireUser } from "@/lib/supabase/server";
import { hoy, sumarDias } from "@/lib/fechas";
import { cuentaDeComentario, leerMonto, leerMovimientos, llaveMov } from "@/lib/importar";
import { leerEsquema, type NodoEsquema } from "@/lib/universo";
import { trmHoy } from "@/lib/cuentas";
import { agendar, calificarExamen, comoBanco, comoExamen, comoFicha, esNota, estadoTrasNota, leerFicha, sumarAlBanco, type Agenda, type DetalleTema, type Fallo, type Lectura, type Nota, type Respuesta, type Resultado } from "@/lib/bitacora";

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
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const redondo = (n: number, d = 0) => Math.round(n * 10 ** d) / 10 ** d;

/**
 * Guarda un movimiento. `monto` llega en la moneda de la cuenta de origen; `recibido` es lo que
 * llegó a la cuenta de destino cuando las monedas son distintas (ej. 100 USD de ARQ → 350.000 a Nequi).
 * En la base `monto` siempre queda en pesos y `monto_original` en dólares.
 */
export async function crearMovimiento(fd: FormData): Promise<{ error?: string; ok?: string }> {
  const { supabase } = await requireUser();
  const tipo = ["ingreso", "transferencia", "reverso"].includes(txt(fd, "tipo")) ? txt(fd, "tipo") : "gasto";
  const entrada = leerMonto(txt(fd, "monto"));
  const recibido = leerMonto(txt(fd, "recibido"));
  const concepto = txt(fd, "concepto");
  if (!concepto) return { error: "Escribe en qué fue." };
  if (!(entrada > 0)) return { error: "Escribe el monto." };
  const cuentaId = UUID.test(txt(fd, "cuenta")) ? txt(fd, "cuenta") : null;
  const destinoId = tipo === "transferencia" && UUID.test(txt(fd, "destino")) ? txt(fd, "destino") : null;
  if (destinoId && destinoId === cuentaId) return { error: "La cuenta de origen y la de destino son la misma." };

  const ids = [cuentaId, destinoId].filter(Boolean) as string[];
  const { data: cuentas } = ids.length ? await supabase.from("cuentas").select("id, moneda").in("id", ids) : { data: [] };
  const moneda = (id: string | null) => (cuentas ?? []).find((c) => c.id === id)?.moneda as string | undefined;
  const mOrigen = moneda(cuentaId), mDestino = moneda(destinoId);

  let monto = entrada;
  let montoOriginal: number | null = null;
  if (mOrigen === "USD" || mDestino === "USD") {
    const cambio = mOrigen !== mDestino && destinoId && recibido > 0 ? recibido : null;
    const trm = cambio ? null : (await trmHoy())?.valor;
    if (!cambio && !trm) return { error: "No pude consultar el dólar de hoy. Escribe cuánto llegó en la otra moneda." };
    if (mOrigen === "USD") {
      montoOriginal = redondo(entrada, 2);
      monto = mDestino === "COP" && cambio ? redondo(cambio, 2) : redondo(entrada * trm!);
    } else {
      monto = redondo(entrada, 2);
      montoOriginal = cambio ? redondo(cambio, 2) : redondo(entrada / trm!, 2);
    }
  }

  const { error } = await supabase.from("movimientos").insert({
    tipo, concepto, monto: redondo(monto, 2), monto_original: montoOriginal, fecha: fecha(fd),
    cuenta_id: cuentaId, destino_id: destinoId,
    categoria: txt(fd, "categoria") || "Otros",
    subcategoria: opcional(fd, "subcategoria"),
    comentario: opcional(fd, "comentario"),
  });
  if (error) return { error: error.message };
  refrescar();
  return { ok: "Guardado ✓" };
}

/** «Cuadrar»: escribes el saldo real de la cuenta; se guarda cuánto faltaba por registrar. */
export async function cuadrarCuenta(id: string, valor: string): Promise<{ error?: string; diferencia?: number }> {
  const real = leerMonto(valor) * (/^\s*-/.test(valor) ? -1 : 1);
  if (!UUID.test(id) || !Number.isFinite(real) || valor.trim() === "") return { error: "Escribe el saldo que ves en la app del banco." };
  const { supabase, userId } = await requireUser();
  const { data: actual } = await supabase.from("saldos_cuentas").select("saldo").eq("id", id).maybeSingle();
  if (!actual) return { error: "No encontré esa cuenta." };
  const saldoApp = Number(actual.saldo);
  const { error: e1 } = await supabase.from("cuadres").insert({ user_id: userId, cuenta_id: id, saldo_app: saldoApp, saldo_real: real });
  if (e1) return { error: e1.message };
  const { error: e2 } = await supabase.from("cuentas").update({ saldo_inicial: real, corte: new Date().toISOString() }).eq("id", id);
  if (e2) return { error: e2.message };
  refrescar();
  return { diferencia: redondo(real - saldoApp, 2) };
}

export async function borrarMovimiento(fd: FormData) {
  const { supabase } = await requireUser();
  await supabase.from("movimientos").delete().eq("id", txt(fd, "id"));
  refrescar();
}

const TIPOS_MOV = ["gasto", "ingreso", "transferencia", "reverso"];
const CAMPOS_MOV = ["fecha", "tipo", "concepto", "categoria", "subcategoria", "comentario", "monto", "cuenta_id"] as const;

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
  if (campo === "cuenta_id" && v && !UUID.test(v)) return { error: "Cuenta no válida" };
  const { supabase } = await requireUser();
  const cambios: Record<string, string | number | null> = { [campo]: dato };
  // Si deja de ser transferencia, ya no tiene cuenta de destino.
  if (campo === "tipo" && v !== "transferencia") cambios.destino_id = null;
  // Pasar un movimiento a una cuenta en dólares: se calcula su monto en dólares con la TRM.
  if (campo === "cuenta_id" && v) {
    const [{ data: c }, { data: m }] = await Promise.all([
      supabase.from("cuentas").select("moneda").eq("id", v).maybeSingle(),
      supabase.from("movimientos").select("monto, monto_original").eq("id", id).maybeSingle(),
    ]);
    if (c?.moneda === "USD" && m && m.monto_original == null) {
      const trm = (await trmHoy())?.valor;
      if (!trm) return { error: "No pude consultar el dólar de hoy. Intenta más tarde." };
      cambios.monto_original = redondo(Number(m.monto) / trm, 2);
    }
  }
  const { error } = await supabase.from("movimientos").update(cambios).eq("id", id);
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
    const { data: cuentas } = await supabase.from("cuentas").select("id, nombre, moneda").eq("archivada", false);
    const filas = nuevos.map((m) => ({ ...m, ...cuentaDeComentario(m.comentario, m.tipo, cuentas ?? []) }));
    const { error } = await supabase.from("movimientos").insert(filas);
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

/** Plan de estudio: mete un árbol en la fila, lo saca o lo mueve un puesto. */
export async function planArbol(fd: FormData) {
  const { supabase } = await requireUser();
  const id = txt(fd, "id");
  const op = txt(fd, "op");
  if (!id) return;
  const { data } = await supabase.from("nodos").select("id").eq("tipo", "arbol").not("plan_orden", "is", null).order("plan_orden");
  const antes = (data ?? []).map((a) => a.id as string);
  const fila = [...antes];
  const i = fila.indexOf(id);
  if (op === "agregar" && i === -1) fila.push(id);
  else if (op === "quitar" && i !== -1) fila.splice(i, 1);
  else if (op === "subir" && i > 0) [fila[i - 1], fila[i]] = [fila[i], fila[i - 1]];
  else if (op === "bajar" && i !== -1 && i < fila.length - 1) [fila[i + 1], fila[i]] = [fila[i], fila[i + 1]];
  else return;
  if (op === "quitar") await supabase.from("nodos").update({ plan_orden: null }).eq("id", id).eq("tipo", "arbol");
  await Promise.all(fila.flatMap((x, k) => (antes[k] === x ? [] : [supabase.from("nodos").update({ plan_orden: k + 1 }).eq("id", x).eq("tipo", "arbol")])));
  refrescar();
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
    supabase.from("nodos").select("descripcion, notas, fuente, ficha, examen, banco, ficha_en, repaso_nivel, repaso_proximo").eq("id", id).maybeSingle(),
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
    banco: comoBanco(n.banco),
    fichaEn: n.ficha_en as string | null,
    nivel: Number(n.repaso_nivel) || 0,
    proximo: n.repaso_proximo as string | null,
    ultimoRecordar: lista.find((r) => r.tipo === "recordar") ?? null,
    ultimoExamen: lista.find((r) => r.tipo === "examen") ?? null,
    ultimoBanco: lista.find((r) => r.tipo === "banco") ?? null,
  };
}

export async function guardarNotasNodo(id: string, notas: string) {
  const { supabase } = await requireUser();
  const { error } = await supabase.from("nodos").update({ notas: notas.trim() || null, actualizado: ahora() }).eq("id", id);
  return error ? { error: error.message } : { ok: true };
}

/**
 * Guarda lo que pegaste de la IA: la ficha (con su examen y sus preguntas de repaso) o solo un examen nuevo.
 * Con `destino` «banco», lo que venga son preguntas de repaso y se suman a las que tenías. Se vuelve a leer aquí.
 */
export async function guardarFicha(id: string, texto: string, destino?: "banco"): Promise<{ ok: true; estado: string; modo: Lectura["modo"]; preguntas: number; banco: number } | Fallo> {
  const lectura = leerFicha(String(texto ?? "").slice(0, 250000), destino === "banco" ? "banco" : undefined);
  if (lectura.faltan.length) return fallo(lectura.faltan[0]);
  const { supabase } = await requireUser();
  const { data: nodo } = await supabase.from("nodos").select("estado, ficha, banco, repaso_proximo").eq("id", id).maybeSingle();
  if (!nodo) return fallo("No encontré el tema.");
  if (destino === "banco") {
    if (!comoFicha(nodo.ficha)) return fallo("Este tema todavía no tiene ficha. Pega primero la ficha completa.");
    const antes = comoBanco(nodo.banco);
    const banco = sumarAlBanco(antes, lectura.banco, ahora());
    const suma = banco.preguntas.length - (antes?.preguntas.length ?? 0);
    if (!suma) return fallo("Esas preguntas ya estaban guardadas.");
    const { error } = await supabase.from("nodos").update({ banco, actualizado: ahora() }).eq("id", id);
    if (error) return fallo(error.message);
    refrescar();
    return { ok: true, estado: nodo.estado as string, modo: "banco", preguntas: 0, banco: suma };
  }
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
  // Una ficha nueva trae su propio banco; preguntas de repaso sueltas se suman a las que había.
  if (lectura.banco.length)
    cambios.banco = lectura.modo === "ficha"
      ? { preguntas: lectura.banco, vistas: [], creado: ahora() }
      : sumarAlBanco(comoBanco(nodo.banco), lectura.banco, ahora());
  const { error } = await supabase.from("nodos").update(cambios).eq("id", id);
  if (error) return fallo(error.message);
  refrescar();
  return { ok: true, estado, modo: lectura.modo, preguntas: lectura.preguntas.length, banco: lectura.banco.length };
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

/** Lo que llega del navegador, recortado y con valores válidos. */
const limpiarRespuestas = (respuestas: Respuesta[]): Respuesta[] =>
  (Array.isArray(respuestas) ? respuestas : []).slice(0, 300).map((r) => ({
    n: Number(r?.n) || 0,
    elegida: typeof r?.elegida === "string" ? r.elegida.slice(0, 1).toUpperCase() : undefined,
    confianza: CONFIANZAS.includes(String(r?.confianza)) ? r.confianza : undefined,
    propia: PROPIAS.includes(String(r?.propia)) ? r.propia : undefined,
    texto: typeof r?.texto === "string" ? r.texto.trim().slice(0, 2000) || undefined : undefined,
  }));

/** Califica el examen contra las respuestas guardadas (no contra lo que diga el navegador) y agenda el repaso. */
export async function guardarExamen(id: string, respuestas: Respuesta[]): Promise<(Agenda & { resultado: Resultado }) | Fallo> {
  const { supabase } = await requireUser();
  const { data: nodo } = await supabase.from("nodos").select("estado, repaso_nivel, examen").eq("id", id).maybeSingle();
  const examen = comoExamen(nodo?.examen);
  if (!nodo || !examen) return fallo("Este tema no tiene examen.");
  const limpias = limpiarRespuestas(respuestas);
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

/**
 * Repaso con preguntas que nunca habías visto: se califican contra las guardadas y quedan vistas.
 * Las falladas no se repiten: la nota baja y el tema vuelve antes, con otras preguntas.
 */
export async function guardarRepasoBanco(id: string, respuestas: Respuesta[]): Promise<(Agenda & { resultado: Resultado }) | Fallo> {
  const { supabase } = await requireUser();
  const { data: nodo } = await supabase.from("nodos").select("estado, repaso_nivel, banco").eq("id", id).maybeSingle();
  const banco = comoBanco(nodo?.banco);
  if (!nodo || !banco) return fallo("Este tema no tiene preguntas de repaso.");
  const limpias = limpiarRespuestas(respuestas);
  const pedidas = new Set(limpias.map((r) => r.n));
  const preguntas = banco.preguntas.filter((p) => pedidas.has(p.n));
  if (!preguntas.length) return fallo("No encontré esas preguntas. Recarga la página.");
  const resultado = calificarExamen(preguntas, limpias);
  const vistas = [...new Set([...banco.vistas, ...preguntas.map((p) => p.n)])];
  const agenda = await agendarRepaso(supabase, id, nodo, resultado.nota, { banco: { ...banco, vistas } });
  if (!agenda.ok) return agenda;
  const { error } = await supabase.from("repasos").insert({
    nodo_id: id, tipo: "banco", nota: resultado.nota, puntaje: resultado.puntaje, total: resultado.total,
    falsas: resultado.falsas.length, detalle: limpias,
  });
  if (error) return fallo(error.message);
  refrescar();
  return { ...agenda, resultado };
}
