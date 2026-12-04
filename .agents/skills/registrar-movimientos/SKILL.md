---
name: registrar-movimientos
description: Lee pantallazos, fotos de recibos, audios o texto con gastos e ingresos, los organiza y los guarda en la app Polímata. Úsala siempre que el usuario mande pantallazos de Nequi, Nu, Bancolombia u otra app de pagos, fotos de facturas, un audio o nota con lo que gastó, o diga «registra esto», «anota estos gastos», «organízame los gastos», «mete esto en finanzas», «cuánto llevo gastado este mes» o «cómo voy de plata», aunque no nombre la skill. Funciona en Claude Code, Codex, Cursor y Antigravity. Reemplaza el flujo de Gemini con Google Sheets.
---

# Registrar movimientos en Polímata

Lees lo que el usuario mande (pantallazos, fotos, audio o texto), sacas cada movimiento de dinero, lo organizas y lo guardas en su app Polímata. Para guardar usas el script que viene con esta skill, que sirve en cualquier IA que pueda correr comandos.

- **Script:** `scripts/polimata.mjs`, dentro de la carpeta de esta skill.
- **Requisito:** Node 18 o superior. No hay que instalar nada.

## Pasos

### 1. Lee todo y saca los movimientos

Cada movimiento lleva estos datos:

| Campo | Cómo va |
|---|---|
| `fecha` | `AAAA-MM-DD`. Si el pantallazo no dice el año, usa el más reciente que no sea futuro. «Hoy» y «ayer» se convierten a fecha real con la zona horaria America/Bogota. |
| `tipo` | `gasto`, `ingreso`, `transferencia` o `reverso` (devolución de una compra). Transferencia = plata entre sus propias cuentas (pagar la tarjeta Nu desde Nequi, pasar dólares de ARQ a Nequi) o un envío a una persona cuya finalidad no está clara. |
| `monto` | Número positivo, sin `$` y sin puntos de miles. Decimales con punto: `33320.08`. |
| `concepto` | El comercio o la persona, tal como aparece. |
| `categoria` | Una de la lista de abajo. |
| `subcategoria` | Corta (Supermercado, DiDi, Gimnasio, Nómina…) o vacía. |
| `cuenta` | De dónde salió o a dónde entró la plata: `Nequi`, `Nu` o `ARQ` (los nombres exactos de la app; `node …/polimata.mjs saldos` los muestra). Vacía si no se sabe. |
| `destino` | Solo en transferencias entre sus cuentas: la cuenta que recibe (ej. `Nu` al pagar la tarjeta desde Nequi). |
| `monto` en dólares | Si la cuenta es ARQ (en US$), `monto` va en **dólares**. En una transferencia ARQ → Nequi agrega `recibido` con los pesos que llegaron; si no se ve, la app usa la TRM del día. |
| `comentario` | Si es a cuotas («Nu a 3 meses») y cualquier duda. Si algo no se lee bien, escribe `REVISAR`. |

**Categorías**
- Gastos: Alimentación, Transporte, Viajes, Compras, Ocio y caprichos, Hogar / Personal, Personal, Cuidado Personal, Salud, Educación / Herr., Servicios, Trabajo, Transferencias por aclarar, Otros.
- Ingresos: Trabajo, Ingresos familiares, Otros ingresos.

**Pistas de categoría**

| Si dice… | Categoría | Subcategoría |
|---|---|---|
| D1, Carulla, Éxito, Ara | Alimentación | Supermercado |
| Domino's, restaurantes | Alimentación | Restaurante |
| DiDi, Uber, Cívica, Metro | Transporte | DiDi, Uber o Metro / Cívica |
| Smart Fit, barbería | Cuidado Personal | Gimnasio o Corte de pelo |
| Hetzner, Claude, Anthropic, ChatGPT | Educación / Herr. | IA / Software o Cloud / VPS |
| Tigo, Une, Claro, Movistar | Servicios | Telefonía / internet |
| Iglesia, diezmo | Personal | Donación religiosa |
| Nómina, MCM Trading SAS | Trabajo (ingreso) | Nómina |
| EMILCE PEREZ QUINTERO | Hogar / Personal | Transferencia familiar |

**Reglas para leer**
- Un movimiento que sale en dos pantallazos se cuenta una sola vez.
- No cuentes los saldos ni los «disponible» como movimientos.
- Una compra en cuotas se registra por el **valor total** el día de la compra, con las cuotas anotadas en el comentario.
- El **pago de la tarjeta Nu** no es un gasto: es `transferencia` con `cuenta: "Nequi"` y `destino: "Nu"`. Los gastos ya se contaron cuando se compró con Nu.
- Nu es tarjeta de crédito: un gasto con `cuenta: "Nu"` sube la deuda; el pago la baja.
- Si te mandan un **audio**:
  - Si tu herramienta puede transcribirlo, transcríbelo y sigue igual.
  - Si no puede, pídele al usuario que lo dicte o lo escriba.
  - Un audio tipo «gasté 15 mil en almuerzo» es un gasto de 15000 en Alimentación con fecha de hoy.

### 2. Muestra la tabla y pregunta una sola cosa

Muestra la tabla con fecha, tipo, monto, concepto y categoría, más el total de ingresos y de gastos. Pregunta: **«¿Los guardo?»**.

Si el usuario ya dijo «guárdalos sin preguntar», salta este paso.

### 3. Guarda

Escribe los movimientos en un archivo JSON temporal, fuera del repositorio, por ejemplo en la carpeta temporal del sistema:

```json
[
  { "fecha": "2026-11-05", "tipo": "gasto", "monto": 17540, "concepto": "Tienda D1 Sabaneta",
    "categoria": "Alimentación", "subcategoria": "Supermercado", "comentario": null, "cuenta": "Nu" },
  { "fecha": "2026-11-21", "tipo": "transferencia", "monto": 350000, "concepto": "Pago tarjeta Nu",
    "categoria": "Otros", "cuenta": "Nequi", "destino": "Nu" },
  { "fecha": "2026-11-22", "tipo": "transferencia", "monto": 100, "concepto": "ARQ a Nequi",
    "categoria": "Otros", "cuenta": "ARQ", "destino": "Nequi", "recibido": 351000 }
]
```

Después corre:

```bash
node <carpeta-de-esta-skill>/scripts/polimata.mjs agregar <archivo.json>
```

El script:
- inicia sesión con la cuenta del usuario;
- **omite los repetidos**, es decir, los que tienen la misma fecha, tipo, monto y concepto;
- guarda el resto;
- imprime el resumen del mes y cuánta plata queda en cada cuenta.

Si quieres ver qué haría sin guardar nada, usa `revisar` en lugar de `agregar`. Al terminar, borra el archivo temporal.

### 4. Confirma en una o dos líneas

Di cuántos guardaste, cuántos ya estaban, cómo va el balance del mes y cuánto queda en cada cuenta.

## Otras preguntas

| El usuario pregunta… | Comando |
|---|---|
| «¿Cómo voy este mes?» | `node …/polimata.mjs resumen` |
| «¿Cómo me fue en octubre?» | `node …/polimata.mjs resumen 2026-10` |
| «¿Qué fue lo último que anoté?» | `node …/polimata.mjs ultimos 15` |
| «¿Cuánta plata tengo?» | `node …/polimata.mjs saldos` |

Si el saldo de una cuenta no coincide con el del banco, el usuario lo corrige en la app: **Dinero → Tu plata hoy → Cuadrar**.

## Si el script falla

- **«Faltan credenciales».** El usuario debe crear el archivo `~/.polimata` (en Windows, `C:\Users\<usuario>\.polimata`) con estas dos líneas:

  ```
  POLIMATA_EMAIL=su-correo
  POLIMATA_PASSWORD=su-contraseña-de-la-app
  ```

  **Nunca** le pidas la contraseña ni la escribas tú: que la escriba él en ese archivo.
- **No puedes correr comandos** (por ejemplo, en un chat web). Entrégale este bloque para que lo pegue en la app, en **Dinero → Registrar desde pantallazos**:

  El comentario (última columna) empieza con la cuenta; entre cuentas propias va `origen → destino`. Ahí el monto va siempre en pesos; si es de ARQ, agrega los dólares al comentario: `ARQ → Nequi US$100`.

  ```
  MOVIMIENTOS
  2026-11-05 | gasto | 17540 | Tienda D1 Sabaneta | Alimentación | Supermercado | Nu
  2026-11-21 | transferencia | 350000 | Pago tarjeta Nu | Otros | Pago tarjeta | Nequi → Nu
  FIN
  ```

## Reglas

- No inventes movimientos ni montos. Si algo no se lee, pregunta o márcalo con `REVISAR`.
- No borres ni edites movimientos que ya existen. Eso se hace en la app, tocando la celda en la tabla de Dinero.
- Escríbele al usuario en español, corto y claro (tiene TDAH): primero la tabla y luego una sola pregunta.
