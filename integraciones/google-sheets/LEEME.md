# Google Sheets → Polímata (automático)

Sigues anotando en tu hoja **«Gastos e ingresos» → pestaña BD**, tú o Gemini, como siempre. Cada 15 minutos las filas nuevas pasan solas a la app.

## Instalar (5 minutos, una sola vez)

1. Abre tu hoja «Gastos e ingresos».
2. Menú **Extensiones → Apps Script**.
3. Borra lo que haya en el editor y pega todo el contenido de [`Polimata.gs`](./Polimata.gs). Guarda con 💾.
4. A la izquierda, toca **⚙ Configuración del proyecto**. Abajo, en **Propiedades del script**, toca **Agregar propiedad del script** y crea estas dos:

   | Propiedad | Valor |
   |---|---|
   | `POLIMATA_EMAIL` | el correo con el que entras a la app |
   | `POLIMATA_PASSWORD` | la contraseña de la app |

   Guarda.
5. Vuelve al editor (`<>`). Arriba, en el menú de funciones, elige **`instalar`** y toca **▶ Ejecutar**.
6. Google te pide permisos. Toca **Revisar permisos**, elige tu cuenta, luego **Configuración avanzada → Ir a … (no seguro)** y **Permitir**. Sale «no seguro» porque el script es tuyo y no está publicado. Solo pide acceso a esta hoja y a la conexión con la app.

Listo. Aparece un aviso con cuántas filas mandó. Recarga la hoja y verás el menú **Polímata** con estas opciones:

- **Sincronizar ahora**: manda lo nuevo sin esperar los 15 minutos.
- **Activar sincronización automática**: vuelve a instalar el reloj, por si lo borraste.

## Cómo funciona

- La **columna L («Polímata»)** marca cada fila:

  | Marca | Qué significa |
  |---|---|
  | `✓ 30/11 14:05` | Se mandó a la app en esa fecha y hora. |
  | `✓ ya estaba` | Ya existía en la app y no se repitió. |
  | `⚠ fecha` / `⚠ monto` / `⚠ tipo «…»` | La fila tiene un dato raro y no se mandó. Corrígelo y en la siguiente vuelta se vuelve a intentar sola. |

- La primera vez marca tus filas viejas como «ya estaba» porque ya están en la app. **No duplica nada.**
- Una fila con marca no se vuelve a mandar, aunque la borres en la app.
- El **Tipo** debe empezar por Gasto, Ingreso, Transferencia o Reverso. También sirven «Transferencia enviada», «Devolución», etc.
- La **Fecha** puede ser fecha de la hoja o texto `30/11/2026`.
- El **Monto** puede llevar `$` y comas (`$70,000.00`).
- **Cuenta (columna H)**: de dónde salió o a dónde entró la plata. Usa el nombre exacto de la app: `Nequi`, `Nu`, `ARQ`.
  - Si la plata pasó entre tus cuentas, escribe origen → destino y pon el Tipo en Transferencia. Ejemplos: `Nequi → Nu` (pagar la tarjeta), `ARQ → Nequi`. No cuenta como gasto.
  - Vacía: el movimiento entra a la app sin cuenta y no mueve ningún saldo.
  - Un nombre que la app no conoce sale con `⚠ cuenta «…» no existe en la app`.
- **Moneda (columna I)**: `COP` o `USD`. Con `USD`, el Monto está en dólares y la app lo pasa a pesos con la TRM del día.

## Pestaña «Cuentas»

En cada vuelta el script escribe ahí el saldo de hoy de cada cuenta, el total en pesos y el dólar del día. No la edites a mano: si un saldo no cuadra con tu banco, usa **Cuadrar** en la app (Dinero → Tu plata hoy). Debajo está el resumen histórico que antes estaba en K1:L4 de la BD.

## Ojo

- **Después de actualizar este script, vuelve a pegarlo** en Extensiones → Apps Script (pasos 2 y 3). No hace falta repetir los demás.
- **Si corriges una fila que ya se mandó**, la app no se entera. Corrígela también en la app, tocando la celda en Dinero, o borra la marca de la columna L para que se mande de nuevo.
- **Dos gastos idénticos el mismo día** (misma fecha, tipo, monto y concepto) se toman como uno solo. Si de verdad fueron dos, cambia un poco el concepto (por ejemplo, «DiDi 2»).
- Tu contraseña queda guardada en las propiedades del script. Solo tú las ves, porque el script vive dentro de tu hoja. Si cambias la contraseña de la app, actualízala ahí.
