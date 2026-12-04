#!/usr/bin/env node
// Polímata · guarda y consulta movimientos de dinero en la app desde cualquier IA
// (Claude Code, Codex, Cursor, Antigravity…). Solo necesita Node 18+; no instala nada.
//
//   node polimata.mjs agregar movimientos.json      guarda (omite repetidos)
//   node polimata.mjs agregar - < movimientos.json  igual, leyendo de la entrada estándar
//   node polimata.mjs revisar movimientos.json      muestra qué se guardaría, sin guardar
//   node polimata.mjs resumen [AAAA-MM]             totales del mes (por defecto, el actual)
//   node polimata.mjs ultimos [N]                   últimos N movimientos (por defecto 15)
//   node polimata.mjs saldos                        cuánta plata hay hoy en cada cuenta
//
// Credenciales: POLIMATA_EMAIL y POLIMATA_PASSWORD, en variables de entorno o en el archivo
// ~/.polimata (líneas CLAVE=valor). Ese archivo es tuyo y nunca se sube a ningún lado.

import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// La URL y la llave publicable son públicas por diseño: la seguridad la dan el login y RLS.
const URL_SB = process.env.POLIMATA_SUPABASE_URL ?? "https://xtbwtncyhppvsivlrhjy.supabase.co";
const LLAVE = process.env.POLIMATA_SUPABASE_KEY ?? "sb_publishable_O7J75jqbz78kSqeMiFzt_g_zQd2ysIl";

const TIPOS = ["gasto", "ingreso", "transferencia", "reverso"];
const ARCHIVO_CRED = join(homedir(), ".polimata");

function fallar(msg) {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

function credenciales() {
  const env = { ...process.env };
  if (existsSync(ARCHIVO_CRED)) {
    for (const linea of readFileSync(ARCHIVO_CRED, "utf8").split(/\r?\n/)) {
      const m = linea.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
      if (m && !env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  if (!env.POLIMATA_EMAIL || !env.POLIMATA_PASSWORD) {
    fallar(`Faltan credenciales. Crea el archivo ${ARCHIVO_CRED} con:\nPOLIMATA_EMAIL=tu@correo.com\nPOLIMATA_PASSWORD=tu-contraseña-de-la-app`);
  }
  return { email: env.POLIMATA_EMAIL, password: env.POLIMATA_PASSWORD };
}

async function pedir(ruta, { token, ...opciones } = {}) {
  const r = await fetch(`${URL_SB}${ruta}`, {
    ...opciones,
    headers: { apikey: LLAVE, "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...opciones.headers },
  });
  const texto = await r.text();
  const datos = texto ? JSON.parse(texto) : null;
  if (!r.ok) fallar(datos?.msg ?? datos?.message ?? datos?.error_description ?? `Error ${r.status}`);
  return datos;
}

async function entrar() {
  const { email, password } = credenciales();
  const d = await pedir("/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email, password }) });
  return d.access_token;
}

/** "33.320,08" · "$ 17.540" · "1,342,000" · "33320.08" → número */
function leerMonto(v) {
  if (typeof v === "number") return Math.abs(v);
  const s = String(v).replace(/[^\d.,]/g, "");
  // El último separador seguido de 1–2 dígitos es el decimal ("$70,000.00", "33.320,08").
  const i = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
  const dec = i >= 0 ? s.length - i - 1 : 0;
  if (dec === 1 || dec === 2) return Number(s.slice(0, i).replace(/[.,]/g, "") + "." + s.slice(i + 1));
  return Number(s.replace(/[.,]/g, ""));
}

function leerFecha(v) {
  const t = String(v ?? "").trim();
  const iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  const lat = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  const p = iso ? [iso[1], iso[2], iso[3]] : lat ? [lat[3], lat[2], lat[1]] : null;
  if (!p) return null;
  const f = `${p[0]}-${p[1].padStart(2, "0")}-${p[2].padStart(2, "0")}`;
  const d = new Date(`${f}T12:00:00Z`);
  return !isNaN(d) && d.toISOString().slice(0, 10) === f ? f : null;
}

function validar(lista) {
  if (!Array.isArray(lista)) fallar("El JSON debe ser una lista: [ { fecha, tipo, monto, concepto, categoria, ... } ]");
  const ok = [];
  const errores = [];
  lista.forEach((m, i) => {
    const fecha = leerFecha(m.fecha);
    const tipo = String(m.tipo ?? "").toLowerCase().trim();
    const monto = Math.round(leerMonto(m.monto ?? 0) * 100) / 100;
    const concepto = String(m.concepto ?? "").trim();
    const problema = !fecha ? "fecha no válida" : !TIPOS.includes(tipo) ? `tipo «${m.tipo}» no válido` : !(monto > 0) ? "monto no válido" : !concepto ? "falta concepto" : null;
    if (problema) return void errores.push(`#${i + 1} ${concepto || "(sin concepto)"}: ${problema}`);
    ok.push({
      fecha, tipo, monto, concepto: concepto.slice(0, 200),
      categoria: String(m.categoria ?? "").trim() || "Otros",
      subcategoria: String(m.subcategoria ?? "").trim() || null,
      comentario: String(m.comentario ?? "").trim() || null,
      // Se resuelven con las cuentas de la app al guardar (ver ponerCuentas).
      _cuenta: String(m.cuenta ?? "").trim() || null,
      _destino: tipo === "transferencia" ? String(m.destino ?? "").trim() || null : null,
      _usd: String(m.moneda ?? "").trim().toUpperCase() === "USD",
      _recibido: m.recibido != null && m.recibido !== "" ? leerMonto(m.recibido) : null,
    });
  });
  return { ok, errores };
}

/** TRM de hoy: la oficial (datos.gov.co) y, si falla, una tasa de mercado. */
async function trmHoy() {
  try {
    const r = await fetch("https://www.datos.gov.co/resource/32sa-8pi3.json?$select=valor&$order=vigenciadesde%20DESC&$limit=1");
    const v = Number((await r.json())[0]?.valor);
    if (v > 1000) return v;
  } catch {}
  try {
    const v = Number((await (await fetch("https://open.er-api.com/v6/latest/USD")).json()).rates?.COP);
    if (v > 1000) return v;
  } catch {}
  return null;
}

/**
 * Cambia los nombres de cuenta por sus id y deja `monto` en pesos y `monto_original` en dólares
 * cuando el movimiento toca una cuenta en USD. Devuelve un error o null.
 */
function ponerCuentas(m, cuentas, trm) {
  const buscar = (n) => cuentas.find((c) => c.nombre.toLowerCase() === n.toLowerCase());
  const { _cuenta: a, _destino: b, _usd: enDolares, _recibido: recibido } = m;
  for (const k of ["_cuenta", "_destino", "_usd", "_recibido"]) delete m[k];
  const origen = a ? buscar(a) : null;
  if (a && !origen) return `la cuenta «${a}» no existe (hay: ${cuentas.map((c) => c.nombre).join(", ")})`;
  const destino = b ? buscar(b) : null;
  if (b && !destino) return `la cuenta «${b}» no existe`;
  if (destino && destino.id === origen?.id) return "origen y destino son la misma cuenta";
  if (destino && !origen) return "una transferencia entre cuentas necesita la cuenta de origen";
  m.cuenta_id = origen?.id ?? null;
  m.destino_id = destino?.id ?? null;
  m.monto_original = null;
  const usdOrigen = origen?.moneda === "USD", usdDestino = destino?.moneda === "USD";
  if (!enDolares && !usdOrigen && !usdDestino) return null;
  // Lo que llegó a la otra cuenta, si las monedas son distintas (ej. 100 USD → 350.000 COP).
  const cambio = destino && usdOrigen !== usdDestino && recibido > 0 ? recibido : null;
  const enUsd = enDolares || usdOrigen; // `monto` vino en dólares
  if (!cambio && !trm) return "no pude consultar el dólar de hoy: agrega «recibido»";
  if (enUsd) {
    m.monto_original = m.monto;
    m.monto = cambio && !usdDestino ? cambio : Math.round(m.monto * trm);
  } else {
    m.monto_original = cambio ?? Math.round((m.monto / trm) * 100) / 100;
  }
  return null;
}

const llave = (m) => `${m.fecha}|${m.tipo}|${Number(m.monto).toFixed(2)}|${m.concepto.trim().toLowerCase()}`;
const pesos = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);
const SIGNO = { gasto: "−", ingreso: "+", transferencia: "→", reverso: "↺" };

function leerEntrada(arg) {
  if (!arg) fallar("Indica el archivo JSON (o «-» para leer de la entrada estándar).");
  const texto = arg === "-" ? readFileSync(0, "utf8") : readFileSync(arg, "utf8");
  try {
    return JSON.parse(texto.replace(/^﻿/, ""));
  } catch {
    fallar("El archivo no es JSON válido.");
  }
}

function tabla(lista) {
  for (const m of lista) {
    console.log(`  ${m.fecha}  ${(SIGNO[m.tipo] + pesos(m.monto)).padStart(14)}  ${m.concepto}  · ${m.categoria}${m.subcategoria ? " / " + m.subcategoria : ""}`);
  }
}

async function agregar(arg, soloRevisar) {
  const { ok, errores } = validar(leerEntrada(arg));
  if (errores.length) console.log(`⚠ ${errores.length} no se pueden guardar:\n  ${errores.join("\n  ")}`);
  if (!ok.length) fallar("No hay movimientos válidos.");

  const token = await entrar();
  if (ok.some((m) => m._cuenta || m._usd)) {
    const cuentas = await pedir("/rest/v1/cuentas?select=id,nombre,moneda&archivada=eq.false", { token });
    const trm = ok.some((m) => m._usd || m._cuenta || m._destino) ? await trmHoy() : null;
    for (let i = ok.length - 1; i >= 0; i--) {
      const e = ponerCuentas(ok[i], cuentas, trm);
      if (e) { console.log(`⚠ ${ok[i].concepto}: ${e}`); ok.splice(i, 1); }
    }
    if (!ok.length) fallar("No hay movimientos válidos.");
  } else ok.forEach((m) => ponerCuentas(m, [], null));
  const fechas = ok.map((m) => m.fecha).sort();
  const existentes = await pedir(
    `/rest/v1/movimientos?select=fecha,tipo,monto,concepto&fecha=gte.${fechas[0]}&fecha=lte.${fechas.at(-1)}`,
    { token },
  );
  const vistos = new Set(existentes.map((m) => llave({ ...m, monto: Number(m.monto) })));
  const nuevos = [];
  const repetidos = [];
  for (const m of ok) {
    if (vistos.has(llave(m))) repetidos.push(m);
    else { vistos.add(llave(m)); nuevos.push(m); }
  }

  if (repetidos.length) console.log(`↷ ${repetidos.length} ya estaban en la app (se omiten).`);
  if (!nuevos.length) return console.log("Nada nuevo que guardar.");
  console.log(`${soloRevisar ? "Se guardarían" : "Guardando"} ${nuevos.length}:`);
  tabla(nuevos);
  if (soloRevisar) return;

  await pedir("/rest/v1/movimientos", { token, method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(nuevos) });
  const g = nuevos.filter((m) => m.tipo === "gasto").reduce((s, m) => s + m.monto, 0);
  const i = nuevos.filter((m) => m.tipo === "ingreso").reduce((s, m) => s + m.monto, 0);
  console.log(`✓ Guardados ${nuevos.length}.${i ? ` Ingresos +${pesos(i)}.` : ""}${g ? ` Gastos −${pesos(g)}.` : ""}`);
  await resumen(nuevos.at(-1).fecha.slice(0, 7), token);
  await saldos(token);
}

async function saldos(tokenPrevio) {
  const token = tokenPrevio ?? (await entrar());
  const filas = await pedir("/rest/v1/saldos_cuentas?select=nombre,tipo,moneda,saldo&order=orden", { token });
  if (!filas.length) return console.log("\nNo hay cuentas creadas en la app.");
  const trm = filas.some((c) => c.moneda === "USD") ? await trmHoy() : null;
  let total = 0;
  console.log("\nTu plata hoy");
  for (const c of filas) {
    const s = Number(c.saldo);
    const cop = c.moneda === "USD" ? (trm ? s * trm : 0) : s;
    total += cop;
    const texto = c.tipo === "tarjeta" ? (s < 0 ? `debes ${pesos(-s)}` : "sin deuda") : c.moneda === "USD" ? `US$${s}${trm ? ` ≈ ${pesos(cop)}` : ""}` : pesos(s);
    console.log(`  ${c.nombre.padEnd(10)} ${texto}`);
  }
  console.log(`  Total      ${pesos(total)}${trm ? ` (dólar a ${pesos(trm)})` : ""}`);
}

async function resumen(mes, tokenPrevio) {
  const m = mes ?? new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date()).slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(m)) fallar("El mes va como AAAA-MM.");
  const token = tokenPrevio ?? (await entrar());
  const [a, mm] = m.split("-").map(Number);
  const hasta = mm === 12 ? `${a + 1}-01-01` : `${a}-${String(mm + 1).padStart(2, "0")}-01`;
  const filas = await pedir(`/rest/v1/movimientos?select=tipo,monto,categoria&fecha=gte.${m}-01&fecha=lt.${hasta}`, { token });
  const suma = (t) => filas.filter((f) => f.tipo === t).reduce((s, f) => s + Number(f.monto), 0);
  const entro = suma("ingreso");
  const salio = suma("gasto") - suma("reverso");
  const cats = new Map();
  for (const f of filas.filter((f) => f.tipo === "gasto")) cats.set(f.categoria, (cats.get(f.categoria) ?? 0) + Number(f.monto));
  console.log(`\n${m} · ${filas.length} movimientos`);
  console.log(`  Entró   ${pesos(entro)}\n  Salió   ${pesos(salio)}\n  Balance ${pesos(entro - salio)}`);
  const top = [...cats].sort((x, y) => y[1] - x[1]).slice(0, 5);
  if (top.length) console.log(`  Top gastos: ${top.map(([c, v]) => `${c} ${pesos(v)}`).join(" · ")}`);
}

async function ultimos(n = 15) {
  const token = await entrar();
  const filas = await pedir(`/rest/v1/movimientos?select=fecha,tipo,monto,concepto,categoria,subcategoria&order=fecha.desc,created_at.desc&limit=${Number(n) || 15}`, { token });
  tabla(filas.map((f) => ({ ...f, monto: Number(f.monto) })));
}

const [cmd, arg] = process.argv.slice(2);
const acciones = {
  agregar: () => agregar(arg, false),
  revisar: () => agregar(arg, true),
  resumen: () => resumen(arg),
  ultimos: () => ultimos(arg),
  saldos: () => saldos(),
};
if (!acciones[cmd]) {
  console.log("Uso: node polimata.mjs <agregar|revisar> archivo.json | resumen [AAAA-MM] | ultimos [N] | saldos");
  process.exit(cmd ? 1 : 0);
}
await acciones[cmd]();
