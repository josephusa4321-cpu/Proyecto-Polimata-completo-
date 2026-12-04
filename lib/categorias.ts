/** Ícono de cada categoría de gasto (por palabra clave, sin tildes). */
const ICONOS: [RegExp, string][] = [
  [/aliment|comida|mercado|restaur|almuerzo|cafe/, "🍽️"],
  [/transport|uber|taxi|gasolina|bus|metro|viaje/, "🚗"],
  [/transfer/, "🔁"],
  [/vivienda|arriendo|hogar|casa/, "🏠"],
  [/servicio|factura|internet|celular|luz|agua/, "🧾"],
  [/salud|medic|farmacia|gimnas/, "🩺"],
  [/educa|curso|libro|estudio/, "📚"],
  [/ocio|entreten|salida|cine|juego/, "🎟️"],
  [/ropa|compra|tienda/, "🛍️"],
  [/banco|comision|cuota|interes|tarjeta|deuda/, "🏦"],
  [/suscrip|app|software|digital/, "📱"],
  [/regalo|donac|iglesia|diezmo/, "🎁"],
  [/cuidado|belleza|skincare|personal/, "🧴"],
];

export function iconoCategoria(nombre: string): string {
  const n = nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  return ICONOS.find(([r]) => r.test(n))?.[1] ?? "•";
}
