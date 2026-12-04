/**
 * Polímata · sincroniza la hoja «BD» de «Gastos e ingresos» con la app.
 *
 * Qué hace
 *  - Lee las filas de la hoja BD (Tipo | Fuente / Razón | Monto | Fecha | Categoría | Subcategoría | Comentarios
 *    | Cuenta | Moneda).
 *  - Cuenta (H): de dónde salió o a dónde entró la plata: «Nequi», «Nu», «ARQ».
 *    Si pasó entre tus cuentas: «Nequi → Nu» (pagar la tarjeta) o «ARQ → Nequi».
 *  - Moneda (I): COP o USD. Si es USD, el Monto (C) está en dólares y la app lo pasa a pesos con la TRM.
 *  - Manda a la app solo las filas que no tienen marca en la columna L («Polímata»).
 *  - Si la fila ya existe en la app (misma fecha, tipo, monto y concepto) no la repite.
 *  - Marca cada fila enviada con ✓ y la fecha, para no volver a mandarla aunque luego
 *    la borres en la app.
 *  - Escribe en la pestaña «Cuentas» el saldo de hoy de cada cuenta.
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
  hojaCuentas: "Cuentas",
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

/** TRM de hoy (pesos por dólar): la oficial de datos.gov.co; si falla, una tasa de mercado. */
function trmHoy() {
  try {
    const r = UrlFetchApp.fetch("https://www.datos.gov.co/resource/32sa-8pi3.json?$select=valor&$order=vigenciadesde%20DESC&$limit=1", { muteHttpExceptions: true });
    const v = Number(JSON.parse(r.getContentText())[0].valor);
    if (v > 1000) return v;
  } catch (e) {}
  try {
    const r = UrlFetchApp.fetch("https://open.er-api.com/v6/latest/USD", { muteHttpExceptions: true });
    const v = Number(JSON.parse(r.getContentText()).rates.COP);
    if (v > 1000) return v;
  } catch (e) {}
  return null;
}

/** Busca las cuentas por nombre y pone los montos en pesos y en dólares. Devuelve un error o null. */
function ponerCuentas(mov, cuentas, trm) {
  const buscar = (nombre) => cuentas.find((c) => c.nombre.toLowerCase() === String(nombre ?? "").trim().toLowerCase());
  const [a, b] = String(mov._cuenta ?? "").split(/\s*(?:→|->)\s*/);
  const enDolares = mov._moneda === "USD";
  delete mov._cuenta;
  delete mov._moneda;
  const origen = a ? buscar(a) : null;
  if (a && !origen) return `cuenta «${a}» no existe en la app`;
  const destino = b ? buscar(b) : null;
  if (b && !destino) return `cuenta «${b}» no existe en la app`;
  if (destino && mov.tipo !== "transferencia") return "con «→» el tipo debe ser Transferencia";
  if (destino && destino.id === origen.id) return "origen y destino son la misma cuenta";
  mov.cuenta_id = origen ? origen.id : null;
  mov.destino_id = destino ? destino.id : null;
  mov.monto_original = null;
  const tocaUsd = [origen, destino].some((c) => c && c.moneda === "USD");
  if (enDolares || tocaUsd) {
    if (!trm) return "no pude consultar el dólar de hoy";
    if (enDolares) {
      mov.monto_original = mov.monto;
      mov.monto = Math.round(mov.monto * trm);
    } else {
      mov.monto_original = Math.round((mov.monto / trm) * 100) / 100;
    }
  }
  return null;
}

/** Escribe en la pestaña «Cuentas» el saldo de hoy de cada cuenta. */
function escribirSaldos(token, trm) {
  const hoja = SpreadsheetApp.getActive().getSheetByName(POLIMATA.hojaCuentas);
  if (!hoja) return;
  const saldos = pedir("/rest/v1/saldos_cuentas?select=nombre,tipo,moneda,saldo&order=orden", { token });
  const filas = saldos.slice(0, 8).map((c, i) => [c.nombre, c.tipo, c.moneda, Number(c.saldo), c.moneda === "USD" ? `=D${i + 4}*$E$13` : `=D${i + 4}`]);
  while (filas.length < 8) filas.push(["", "", "", "", ""]);
  hoja.getRange(4, 1, 8, 5).setValues(filas);
  if (trm) hoja.getRange(13, 5).setValue(trm);
  hoja.getRange(1, 5).setValue(Utilities.formatDate(new Date(), POLIMATA.zona, "dd/MM/yyyy HH:mm"));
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
    const datos = hoja.getRange(2, 1, ultima - 1, 9).getValues();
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
    const token = entrar();
    const trm = trmHoy();
    if (pendientes.length) {
      const cuentas = pedir("/rest/v1/cuentas?select=id,nombre,moneda&archivada=eq.false", { token });
      for (let i = pendientes.length - 1; i >= 0; i--) {
        const e = ponerCuentas(pendientes[i].mov, cuentas, trm);
        if (e) {
          errores.push({ fila: pendientes[i].fila, error: e });
          pendientes.splice(i, 1);
        }
      }
    }
    errores.forEach((e) => hoja.getRange(e.fila, marca).setValue(`⚠ ${e.error}`));
    if (!pendientes.length) {
      escribirSaldos(token, trm);
      return { enviadas: 0, repetidas: 0, conError: errores.length };
    }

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
    escribirSaldos(token, trm);
    return { enviadas: nuevos.length, repetidas, conError: errores.length };
  } finally {
    bloqueo.releaseLock();
  }
}

/** Convierte una fila de la hoja en un movimiento de la app. */
function leerFila(fila) {
  const [tipoTxt, concepto, montoCelda, fechaCelda, categoria, sub, comentario, cuenta, moneda] = fila;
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
    _cuenta: limpio(cuenta), _moneda: String(moneda ?? "").trim().toUpperCase() === "USD" ? "USD" : "COP",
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
