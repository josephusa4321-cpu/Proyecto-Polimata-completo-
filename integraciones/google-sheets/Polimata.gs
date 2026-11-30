/**
 * Polímata · sincroniza la hoja «BD» de «Gastos e ingresos» con la app.
 *
 * Qué hace
 *  - Lee las filas de la hoja BD (Tipo | Fuente / Razón | Monto | Fecha | Categoría | Subcategoría | Comentarios).
 *  - Manda a la app solo las filas que no tienen marca en la columna L («Polímata»).
 *  - Si la fila ya existe en la app (misma fecha, tipo, monto y concepto) no la repite.
 *  - Marca cada fila enviada con ✓ y la fecha, para no volver a mandarla aunque luego
 *    la borres en la app.
 *
 * Instalación (una sola vez): ver integraciones/google-sheets/LEEME.md
 *  1. Extensiones → Apps Script → borra TODO lo que haya → pega este archivo → Guardar.
 *  2. Configuración del proyecto (⚙) → Propiedades del script → agrega
 *     POLIMATA_EMAIL y POLIMATA_PASSWORD (los de la app).
 *  3. Ejecuta la función «instalar» y acepta los permisos.
 */

const POLIMATA = {
  url: "https://xtbwtncyhppvsivlrhjy.supabase.co",
  // Llave publicable: es pública por diseño; la seguridad la dan tu login y las reglas RLS.
  llave: "sb_publishable_O7J75jqbz78kSqeMiFzt_g_zQd2ysIl",
  hoja: "BD",
  columnaMarca: 12, // L
  cadaMinutos: 15,
  zona: "America/Bogota",
};

/** "Gasto", "Ingreso", "Transferencia enviada", "Reverso", "Devolución"… → tipo de la app. */
function leerTipo(texto) {
  const t = String(texto ?? "").trim().toLowerCase();
  if (/^(gasto|egreso|compra|pago)/.test(t)) return "gasto";
  if (/^(ingreso|entrada)/.test(t)) return "ingreso";
  if (/^(transferencia|env[ií]o)/.test(t)) return "transferencia";
  if (/^(reverso|devoluci[oó]n|reembolso)/.test(t)) return "reverso";
  return null;
}

/** Menú «Polímata» en la hoja. */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Polímata")
    .addItem("Sincronizar ahora", "sincronizarConAviso")
    .addItem("Activar sincronización automática", "instalar")
    .addToUi();
}

/** Crea el disparador cada 15 minutos (sin duplicarlo) y sincroniza una vez. */
function instalar() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === "sincronizar")
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("sincronizar").timeBased().everyMinutes(POLIMATA.cadaMinutos).create();
  const r = sincronizar();
  aviso(`Sincronización automática activada (cada ${POLIMATA.cadaMinutos} min). ${resumen(r)}`);
}

function sincronizarConAviso() {
  aviso(resumen(sincronizar()));
}

/** Manda a la app las filas nuevas. Devuelve { enviadas, repetidas, conError }. */
function sincronizar() {
  const bloqueo = LockService.getScriptLock();
  if (!bloqueo.tryLock(20000)) return { enviadas: 0, repetidas: 0, conError: 0, ocupado: true };
  try {
    const hoja = SpreadsheetApp.getActive().getSheetByName(POLIMATA.hoja);
    if (!hoja) throw new Error(`No encontré la hoja «${POLIMATA.hoja}».`);
    const marca = POLIMATA.columnaMarca;
    if (!hoja.getRange(1, marca).getValue()) hoja.getRange(1, marca).setValue("Polímata").setFontWeight("bold");

    const ultima = hoja.getLastRow();
    if (ultima < 2) return { enviadas: 0, repetidas: 0, conError: 0 };
    const datos = hoja.getRange(2, 1, ultima - 1, 7).getValues();
    const marcas = hoja.getRange(2, marca, ultima - 1, 1).getValues();

    // Filas pendientes: con datos y sin marca.
    const pendientes = [];
    const errores = [];
    datos.forEach((fila, i) => {
      // Las filas con ⚠ se reintentan solas (por si ya las corregiste).
      if (marcas[i][0] && !String(marcas[i][0]).startsWith("⚠")) return;
      if (fila.every((c) => c === "" || c === null)) return;
      const mov = leerFila(fila);
      if (mov.error) errores.push({ fila: i + 2, error: mov.error });
      else pendientes.push({ fila: i + 2, mov });
    });
    errores.forEach((e) => hoja.getRange(e.fila, marca).setValue(`⚠ ${e.error}`));
    if (!pendientes.length) return { enviadas: 0, repetidas: 0, conError: errores.length };

    const token = entrar();
    const fechas = pendientes.map((p) => p.mov.fecha).sort();
    const existentes = pedir(
      `/rest/v1/movimientos?select=fecha,tipo,monto,concepto&fecha=gte.${fechas[0]}&fecha=lte.${fechas[fechas.length - 1]}`,
      { token },
    );
    const vistos = new Set(existentes.map((m) => llave({ ...m, monto: Number(m.monto) })));

    const nuevos = [];
    const marcasNuevas = [];
    let repetidas = 0;
    pendientes.forEach((p) => {
      const k = llave(p.mov);
      if (vistos.has(k)) {
        repetidas++;
        marcasNuevas.push({ fila: p.fila, texto: "✓ ya estaba" });
      } else {
        vistos.add(k);
        nuevos.push(p.mov);
        marcasNuevas.push({ fila: p.fila, texto: `✓ ${Utilities.formatDate(new Date(), POLIMATA.zona, "dd/MM HH:mm")}` });
      }
    });

    if (nuevos.length) {
      pedir("/rest/v1/movimientos", { token, method: "post", headers: { Prefer: "return=minimal" }, payload: JSON.stringify(nuevos) });
    }
    // Solo se marca después de guardar con éxito.
    marcasNuevas.forEach((m) => hoja.getRange(m.fila, marca).setValue(m.texto));
    return { enviadas: nuevos.length, repetidas, conError: errores.length };
  } finally {
    bloqueo.releaseLock();
  }
}

/** Convierte una fila de la hoja en un movimiento de la app. */
function leerFila(fila) {
  const [tipoTxt, concepto, montoCelda, fechaCelda, categoria, sub, comentario] = fila;
  const tipo = leerTipo(tipoTxt);
  if (!tipo) return { error: `tipo «${tipoTxt}»` };
  const monto = leerMonto(montoCelda);
  if (!(monto > 0)) return { error: "monto" };
  const fecha = leerFecha(fechaCelda);
  if (!fecha) return { error: "fecha" };
  const c = String(concepto).trim();
  if (!c) return { error: "concepto" };
  const limpio = (v) => {
    const t = String(v ?? "").trim();
    return t && t !== "—" && t !== "-" ? t : null;
  };
  return {
    tipo, monto: Math.round(monto * 100) / 100, fecha, concepto: c.slice(0, 200),
    categoria: limpio(categoria) || "Otros", subcategoria: limpio(sub), comentario: limpio(comentario),
  };
}

/** 15000 · "$70,000.00" · "33.320,08" · "1.342.000" → número. El último separador con 1–2 dígitos es decimal. */
function leerMonto(v) {
  if (typeof v === "number") return Math.abs(v);
  const s = String(v ?? "").replace(/[^\d.,]/g, "");
  const i = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
  const dec = i >= 0 ? s.length - i - 1 : 0;
  if (dec === 1 || dec === 2) return Number(s.slice(0, i).replace(/[.,]/g, "") + "." + s.slice(i + 1));
  return Number(s.replace(/[.,]/g, ""));
}

/** Fecha real de la celda, o texto «d/m/aaaa» o «aaaa-mm-dd». */
function leerFecha(v) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, POLIMATA.zona, "yyyy-MM-dd");
  const t = String(v ?? "").trim();
  const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const lat = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  const p = iso ? [iso[1], iso[2], iso[3]] : lat ? [lat[3], lat[2], lat[1]] : null;
  if (!p) return null;
  const f = `${p[0]}-${p[1].padStart(2, "0")}-${p[2].padStart(2, "0")}`;
  const d = new Date(`${f}T12:00:00Z`);
  return !isNaN(d) && d.toISOString().slice(0, 10) === f ? f : null;
}

function llave(m) {
  return `${m.fecha}|${m.tipo}|${Number(m.monto).toFixed(2)}|${String(m.concepto).trim().toLowerCase()}`;
}

function entrar() {
  const p = PropertiesService.getScriptProperties();
  const email = p.getProperty("POLIMATA_EMAIL");
  const password = p.getProperty("POLIMATA_PASSWORD");
  if (!email || !password) throw new Error("Faltan POLIMATA_EMAIL y POLIMATA_PASSWORD en Propiedades del script.");
  return pedir("/auth/v1/token?grant_type=password", { method: "post", payload: JSON.stringify({ email, password }) }).access_token;
}

function pedir(ruta, { token, headers = {}, ...opciones } = {}) {
  const r = UrlFetchApp.fetch(POLIMATA.url + ruta, {
    muteHttpExceptions: true,
    contentType: "application/json",
    headers: { apikey: POLIMATA.llave, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    ...opciones,
  });
  const texto = r.getContentText();
  const datos = texto ? JSON.parse(texto) : null;
  if (r.getResponseCode() >= 300) {
    throw new Error(`Polímata respondió ${r.getResponseCode()}: ${(datos && (datos.msg || datos.message || datos.error_description)) || texto}`);
  }
  return datos;
}

function resumen(r) {
  if (r.ocupado) return "Ya había una sincronización en curso.";
  const partes = [`${r.enviadas} enviadas a la app`];
  if (r.repetidas) partes.push(`${r.repetidas} ya estaban`);
  if (r.conError) partes.push(`${r.conError} con error (marcadas con ⚠ en la columna L)`);
  return partes.join(" · ") + ".";
}

function aviso(texto) {
  try {
    SpreadsheetApp.getActive().toast(texto, "Polímata", 8);
  } catch (e) {
    console.log(texto);
  }
}
