Quiero diseñar una para app para móvil y tener controlado mi gasto en todo, solo para mí. Vamos refinando cosas, pide confirmación antes que actuar

¡Me encanta la idea! Hacer una app a medida solo para ti te da la libertad total de diseñarla exactamente según tus manías y necesidades, sin funciones de relleno ni suscripciones absurdas.

Para empezar a poner los cimientos y no ir a ciegas, vamos a definir el bloque 1: Plataforma, enfoque y datos básicos.

Propongo empezar por estas tres decisiones clave:

Sistema operativo: ¿Será para Android, iOS o multiplataforma (por ejemplo, Flutter o React Native)?

Almacenamiento: Al ser solo para ti, ¿prefieres que los datos vivan 100 % en local en el móvil (más rápido, privado y sin servidor) o sincronizados en la nube (por si cambias de teléfono o quieres verlo desde el PC)?

Filosofía de registro: ¿Qué nivel de detalle buscas?

Minimalista: Apuntar solo importe, categoría y fecha en 3 segundos.

Detallado: Diferenciar cuentas/tarjetas (efectivo, débito, crédito), etiquetas, presupuestos mensuales por categoría o gastos recurrentes.

Dime qué te encaja mejor de estos tres puntos y, en cuanto me lo confirmes, pasamos a definir las pantallas principales y el flujo de uso.

1 quiero android y iOS para novia que es iPhone.2 solo en el teléfono, con capacidad de exportar registros a un pc por ej mensuales k semanales. Detallado. Aprovechando que estoy trabajando con metabase en interfaces podría plantear hacer la interfaz ahi

Con esta arquitectura se puede montar un sistema sólido y totalmente a tu medida. Al ser dos personas con sistemas distintos (Android e iOS) pero con almacenamiento 100 % local en cada teléfono, el enfoque queda así:

Arquitectura propuesta
App Móvil (Multiplataforma):

Al necesitar Android e iOS sin mantener dos códigos distintos, lo más directo es ir con Flutter o React Native / Expo, o bien C# (.NET MAUI) si prefieres mantenerte en ecosistema .NET.

Base de datos local: SQLite integrado en cada teléfono. Es ligero, rápido, offline y estándar en ambos sistemas.

El puente hacia el PC y Metabase:

Como Metabase necesita consultar una fuente de datos desde el ordenador (no lee directamente la memoria interna del móvil), la app móvil tendrá un botón de Exportación (semanal, mensual o por rango de fechas) que genere un archivo .csv, un dump .sql o directamente exporte el archivo .db (SQLite) completo para pasarlo al PC (por cable, Telegram, Drive, etc.).

En el PC, puedes apuntar tu instancia de Metabase directamente a ese archivo SQLite (o importar los CSV a una base de datos local) para tener tus dashboards y análisis detallados sin gastar tiempo programando gráficos complejos dentro de la app móvil.

Siguiente paso: Modelo de datos (Bloque 2)
Antes de pensar en pantallas, como buscas un registro detallado, necesitamos definir qué campos exactos va a guardar cada movimiento en SQLite para que luego Metabase pueda explotar bien los datos.

Te propongo esta estructura inicial para cada registro:

Tipo: Gasto / Ingreso / Transferencia entre cuentas.

Importe y Fecha/Hora.

Cuenta / Método de pago: Efectivo, Tarjeta Débito, Tarjeta Crédito, Bizum, Cuenta Principal...

Categoría y Subcategoría: (Ej. Alimentación > Supermercado o Alimentación > Restaurantes).

Etiquetas (Tags): Opcionales para agrupar cosas puntuales (ej. #escapada, #regalo, #suscripción).

Recurrencia: Si es un gasto fijo mensual/anual o puntual.

Nota / Descripción: Texto libre rápido.

¿Me confirmas si esta arquitectura (App multiplataforma + SQLite local + Exportación a Metabase) y estos campos de registro te encajan, o si quieres añadir/quitar algún dato antes de pasar al diseño de pantallas?

Si

Confirmado. Con el modelo de datos cerrado y sabiendo que el análisis pesado va a ir a Metabase, la app móvil debe centrarse en una cosa: que apuntar un gasto detallado sea rápido y cómodo en el día a día, sin fricción.

Pasamos al Bloque 3: Pantallas y flujo de navegación de la app móvil.

Te propongo una estructura limpia de 4 secciones (barra inferior con 3 pestañas + un botón central de acción rápida):

Inicio (Dashboard ligero):

Saldo total y desglose rápido por cuenta (Efectivo, Débito, Crédito...).

Resumen visual simple del mes en curso (Total gastado vs. Total ingresado) y los últimos 5–10 movimientos.

Botón Central (+ Registrar movimiento):

Accesible desde cualquier pantalla.

Selector rápido arriba: Gasto / Ingreso / Transferencia.

Teclado numérico directo para el importe + selectores visuales (iconos) para Cuenta, Categoría/Subcategoría, Etiquetas, opción de Recurrencia y campo de Nota.

Historial (Movimientos):

Lista completa cronológica con buscador por texto y filtros rápidos (por mes, cuenta, categoría o etiqueta) para consultar o editar algún apunte erróneo.

Ajustes y Exportación (El puente a Metabase):

Gestión de tus Cuentas, Categorías/Subcategorías y Gastos recurrentes (para que se creen solos cada mes).

Módulo de Exportación: Selector de periodo (esta semana, este mes, todo el histórico) con botones directos para exportar el archivo .db (SQLite) o .csv mediante el menú compartir nativo del móvil (AirDrop, Telegram, Drive, etc.).

¿Te cuadra esta distribución de 4 bloques para la app, o cambiarías alguna pantalla o flujo antes de elegir la tecnología exacta y pasar al esquema de base de datos?

Si

Perfecto. Con el flujo de pantallas cerrado, vamos al Bloque 4: Stack tecnológico y diseño de la base de datos SQLite.

Para construir la app en Android e iOS sin complicarte la vida con certificados o configuraciones nativas pesadas al principio, las dos mejores opciones son:

Flutter (Dart): Rendimiento nativo fluido, interfaz personalizable desde cero y manejo directo de SQLite (sqflite) y exportación de archivos.

React Native + Expo (TypeScript): Muy rápido de desarrollar, pruebas en tiempo real escaneando un QR en Android e iOS con Expo Go sin compilar binarios pesados cada vez, y SQLite nativo (expo-sqlite). (Nota: para compilar la app final de iOS en ambos casos necesitarás un Mac o usar servicios en la nube como EAS Build de Expo o Codemagic).

Esquema relacional SQLite (Optimizado para Metabase)
Para que al conectar el archivo .db a Metabase puedas hacer cruces de datos limpos sin tener que transformar nada a mano, te propongo estas 5 tablas:

Tabla Campos principales Propósito
cuentas id, nombre, tipo, saldo_inicial, activa Efectivo, Débito, Crédito, Bizum...
categorias id, nombre, padre_id, tipo (gasto/ingreso), icono, color Categorías y subcategorías en una sola tabla jerárquica
movimientos id, tipo, importe, fecha, cuenta_id, cuenta_destino_id, categoria_id, nota, recurrente_id Registro central (incluye transferencias entre cuentas)
etiquetas & movimiento_etiquetas id, nombre / movimiento_id, etiqueta_id Relación N:M para filtrar por #escapada, #regalo, etc.
recurrentes id, tipo, importe, cuenta_id, categoria_id, frecuencia, proxima_fecha, activa Plantilla para automatizar suscripciones y gastos fijos
Antes de empezar a generar código o crear el proyecto:

¿Con qué framework te sientes más cómodo o prefieres trabajar (Flutter, React Native con Expo, u otro como .NET MAUI)?

¿Te encaja este esquema de 5 tablas para SQLite o quieres añadir algún campo extra (por ejemplo, estado pagado/pendiente o divisa)?

Opción 2. Creo q lo ideal sería aprovechar y trabajar con typescript muchas empresas lo piden. Añadir estado pagado, divisa no hace falta.

Excelente elección. React Native + Expo con TypeScript te permite probar la app al instante tanto en tu Android como en el iPhone de tu novia escaneando un QR con Expo Go, y además sumas experiencia real con TypeScript, SQLite y arquitectura limpia.

Incorporando el campo estado (pagado / pendiente) y dejando fuera la divisa (asumiendo euros directamente), el esquema SQLite queda cerrado.

Esquema SQLite definitivo (Versión 1.0)
cuentas: id, nombre, tipo, saldo_inicial, activa

categorias: id, nombre, padre_id, tipo (gasto/ingreso), icono, color

movimientos: id, tipo (gasto/ingreso/transferencia), importe, fecha (ISO 8601 YYYY-MM-DD HH:MM), estado (pagado/pendiente), cuenta_id, cuenta_destino_id, categoria_id, nota, recurrente_id

etiquetas & movimiento_etiquetas: relación N:M para etiquetas (#escapada, #regalo, etc.)

recurrentes: id, tipo, importe, cuenta_id, categoria_id, frecuencia, proxima_fecha, activa

(Tip para Metabase: guardar fecha en formato estándar YYYY-MM-DD HH:MM:SS y añadir una Vista SQL dentro de SQLite que ya una movimientos con cuentas y categorias hará que al importar el .db en Metabase tengas los gráficos listos sin configurar joins cada vez).

Siguiente paso (Bloque 5): Estructura del proyecto y arranque
Antes de escribir la primera línea de código, te propongo organizar el proyecto con esta estructura modular para mantener la lógica de base de datos separada de las pantallas:

Directory tree

Tree

Código

gastos-app/

Copy path

app/
Pantallas y navegación (Expo Router)

Copy path

(tabs)/
Barra inferior: Inicio, Historial, Ajustes

Copy path

nuevo.tsx
Modal rápido para añadir movimiento (+)

Copy path

src/

Copy path

db/
Conexión expo-sqlite, creación de tablas y vistas

Copy path

models/
Interfaces TypeScript (Cuenta, Movimiento, Categoria...)

Copy path

services/
Lógica de negocio (cálculo saldos, recurrentes, exportar .db/.csv)

Copy path

components/
Componentes reutilizables (teclado numérico, selectores)

Copy path
Confirmación antes de actuar:
¿Empezamos generando:

Los comandos de inicialización del proyecto Expo con TypeScript y las dependencias exactas (expo-sqlite, expo-file-system, expo-sharing), junto con

El script SQLite completo (src/db/schema.ts) con las 5 tablas, los índices, una vista preparada para Metabase y categorías iniciales por defecto?

Dime si te parece bien arrancar por ahí o si quieres ajustar algo de la estructura.

Antes de nada podrías generarme una imagen de cómo sería la app vista?

A photograph of two modern smartphones lying side-by-side on a warm minimalist wooden desk, viewed slightly from an upper angle, showing the custom mobile application UI designed for personal expense tracking in Spanish. Natural daylight, shallow depth of field.

On the left, an iPhone displaying the 'Inicio' (Dashboard) screen of the app:

- Top bar: 'Mi Gasto', user icon, month 'Diciembre 2026'.
- A main card showing 'Balance Total': '€1.350,20' in bold numbers, with small sub-text 'Gastado este mes: €842,50' (with red down arrow) and 'Ingresos: €2.192,70' (with green up arrow).
- 'Mis Cuentas' section showing cards for: '💳 Débito: €1.480,20', '💵 Efectivo: €120,00', '💳 Crédito: -€250,00', and '⚡ Bizum: €1.100,00'.
- 'Últimos Movimientos' list with items:
  'Mercadona' - Alimentación • Pagado • -€34,50
  'Gasolinera Repsol' - Transporte • Pagado • -€50,00
  'Netflix' - Suscripciones • Pagado (recurrente) • -€17,99
  'Cena Amigos' - Ocio • Pagado • -€24,00.
- Bottom navigation bar with 4 items and a central floating action button: 'Inicio' (active), 'Historial', a central circular green '+' button, 'Exportar PC', and 'Ajustes'.

On the right, a flagship Android smartphone displaying the 'Nuevo Movimiento' screen:

- Top bar: 'Nuevo Movimiento' with back arrow '←' and '✓ Guardar'.
- Segmented toggle at top: 'Gasto' (active/highlighted), 'Ingreso', 'Transferencia'.
- Large numeric input field showing '€ 34,50'.
- Form fields with icons:
  'Cuenta': '💳 Tarjeta Débito'
  'Categoría': '🛒 Alimentación > Supermercado'
  'Estado': '✓ Pagado' (selected) / '⏳ Pendiente'
  'Nota / Etiquetas': '#semanal • Compra Mercadona'
- A compact integrated numeric keypad below: 1, 2, 3, 4, 5, 6, 7, 8, 9, ., 0, backspace.
- Big primary action button at the bottom: 'Añadir Movimiento'.

The UI has a sleek, modern dark mode aesthetic with deep navy/charcoal background, crisp typography, clean icons, colored category accents (green for income, soft coral/red for expense, subtle badges). The smartphones are realistically rendered with thin bezels, subtle glass reflections, resting naturally on a wooden workspace with a notebook corner and coffee cup softly out of focus in the background., AI generated, generada por IA
Quiero que pueda filtrar columnas de las tablas de la DB por ej si quisiera consultar cuantas veces he tomado vino en nosequé vinoteca. Entonces las entradas deben tener apartado opcional de ubicación o lugar o sitio de confi para poder guardar sitios concretos

¡Añadido! Es una gran idea: para responder a preguntas como "¿cuántas veces he tomado vino en X sitio?" o "¿cuánto me he gastado en cenas en Y lugar?", necesitamos estructurar las ubicaciones de forma organizada, no solo como texto libre en la nota.

Para hacerlo escalable y que en Metabase puedas filtrar, agrupar y hacer mapas de calor por locales, te propongo añadir una tabla específica de lugares:

Actualización del Modelo SQLite
Nueva tabla lugares:

id (INTEGER PRIMARY KEY)

nombre (TEXT) — Ej: "Vinoteca La Tintorería", "Mercadona Barrio", "Bar El Refugio"

categoria_id (INTEGER, FK) — Para asociarlo por defecto (ej. Vinoteca -> Ocio / Restauración)

es_favorito (BOOLEAN) — Tus "sitios de confianza" para que salgan arriba del todo al registrar

notas (TEXT) — Opcional (ej: "Suelen tener buen Ribera" o dirección aproximada)

Modificación en movimientos:

Añadimos lugar_id (INTEGER, NULLABLE, FK -> lugares.id). Así es 100 % opcional.

¿Cómo funcionaría en el día a día al registrar?
En la pantalla de Nuevo Movimiento, debajo de la Categoría, habrá un selector opcional: "📍 Lugar / Establecimiento".

Al pulsar, verás un buscador rápido que te muestra primero tus "Sitios de confianza" (favoritos), los lugares más cercanos/frecuentes, y un botón de "+ Añadir nuevo lugar" por si descubres uno nuevo sobre la marcha.

¿Te parece bien esta incorporación para el modelo y la interfaz, o prefieres ajustar algo antes de que pasemos al código de inicio del proyecto?

Y que opciónnal tenga hora también

¡Perfecto! Incorporamos el campo de hora de manera opcional para que puedas registrar no solo el día, sino el momento exacto (por ejemplo, si quieres ver si tomaste vino en la vinoteca a la hora del aperitivo o en la cena).

En SQLite, en lugar de guardar solo fecha, guardaremos:

fecha (TEXT, formato YYYY-MM-DD, obligatorio).

hora (TEXT, formato HH:MM, opcional / nullable).
(O bien guardar timestamp completo YYYY-MM-DD HH:MM:SS por defecto, permitiendo al usuario decidir si quiere que se guarde la hora o dejarla en blanco/nula si solo apunta el día).

Confirmación final antes de actuar
Tenemos todo lo necesario para empezar a construir. ¿Me das luz verde para generar:

Los comandos de inicialización para configurar tu proyecto Expo + TypeScript con las dependencias necesarias (expo-sqlite, expo-file-system, expo-sharing)?

El esquema de base de datos SQLite definitivo (src/db/schema.ts), incluyendo:

Las tablas cuentas, categorias, lugares (con favoritos), movimientos (con estado, lugar_id, fecha y hora), recurrentes, etiquetas y movimiento_etiquetas.

Una Vista SQL lista para que Metabase pueda leer directamente todas las transacciones cruzadas sin necesidad de hacer JOINs complejos a mano?

Dime si estás listo y arrancamos con el código.

Si pero, he estado trabajando con Claude la vdd , mucho tiempo porque estaba descontento con el rendimiento de Gemini pero me habeis sorprendido para bien de nuevo. Voy a hacer como haría con claude, quiero que (no sé si puedes esto, sino lo hago yo) abrir una sesión para cada parte y así que puedas no tener que usar tanto contexto.

Me alegra leer eso, la verdad. Y tienes toda la razón: dividir un proyecto técnico por módulos en chats separados es una de las mejores prácticas para mantener el foco limpio, evitar ruido en el contexto y obtener respuestas mucho más precisas.

Respecto a tu pregunta: yo no puedo abrir pestañas o conversaciones nuevas por ti desde la interfaz, eso tienes que hacerlo tú manualmente pulsando en "Nuevo chat".

Pero para que puedas hacerlo exactamente igual que con Claude sin perder el hilo ni repetir todo desde cero cada vez, te preparo ahora mismo el "Contexto Maestro" (Prompt de arranque) para que solo tengas que copiarlo y pegarlo al abrir cada sesión nueva.

Cómo organizarlo (y tu Contexto Maestro)
Te propongo dividir el desarrollo en 4 sesiones:

Sesión 1 (Base de Datos y Modelos): Setup de Expo + TypeScript, esquema SQLite (schema.ts), vista para Metabase y tipos/interfaces.

Sesión 2 (Lógica y Exportación): Servicios CRUD, cálculo de saldos, automatización de gastos recurrentes y exportación de .db y .csv.

Sesión 3 (Interfaz y Navegación): Pantallas en Expo Router (Inicio, Nuevo Movimiento con teclado numérico y lugares favoritos, Historial y Ajustes).

Sesión 4 (Metabase en PC): Conexión del archivo .db, consultas SQL y diseño de dashboards para analizar tus gastos, horas y lugares.

Cuando abras el Chat 1, pega este bloque de contexto como primer mensaje:

Markdown
Estamos desarrollando una app móvil personal de control de gastos con **React Native + Expo + TypeScript** y almacenamiento 100 % local en **SQLite (`expo-sqlite`)**, diseñada para Android e iOS, con exportación de `.db` y `.csv` hacia PC para analizar los datos en **Metabase**.

**Regla de trabajo:** Pide confirmación antes de ejecutar o avanzar al siguiente bloque.

**Arquitectura y Base de Datos acordada:**

- **Estructura de carpetas:** `app/(tabs)/` (Inicio, Historial, Ajustes), `app/nuevo.tsx`, `src/db/`, `src/models/`, `src/services/`, `src/components/`.
- **Tablas SQLite:**
  1. `cuentas` (`id`, `nombre`, `tipo`, `saldo_inicial`, `activa`)
  2. `categorias` (`id`, `nombre`, `padre_id`, `tipo` ['gasto'|'ingreso'], `icono`, `color`)
  3. `lugares` (`id`, `nombre`, `categoria_id`, `es_favorito`, `notas`) — Para sitios concretos / de confianza.
  4. `movimientos` (`id`, `tipo` ['gasto'|'ingreso'|'transferencia'], `importe`, `fecha` [YYYY-MM-DD], `hora` [HH:MM opcional], `estado` ['pagado'|'pendiente'], `cuenta_id`, `cuenta_destino_id`, `categoria_id`, `lugar_id` [opcional], `nota`, `recurrente_id`) — Sin divisa (euros por defecto).
  5. `recurrentes` (`id`, `tipo`, `importe`, `cuenta_id`, `categoria_id`, `frecuencia`, `proxima_fecha`, `activa`)
  6. `etiquetas` (`id`, `nombre`) y `movimiento_etiquetas` (`movimiento_id`, `etiqueta_id`).
- **Extra DB:** Incluir una Vista SQL en SQLite que cruce `movimientos` con `cuentas`, `categorias` y `lugares` para facilitar las consultas en Metabase.

**Objetivo de esta Sesión 1:**
Generar los comandos de inicialización del proyecto Expo + TypeScript con sus dependencias (`expo-sqlite`, `expo-file-system`, `expo-sharing`) y escribir `src/db/schema.ts` junto con las interfaces TypeScript en `src/models/`.
Cuando estés listo, abre el nuevo chat, pega ese bloque y arrancamos con la Sesión 1.

Completada la primera

¡Genial! Ya tienes los cimientos de la base de datos y los modelos listos.

Aquí tienes el Contexto Maestro para la Sesión 2 (Lógica de negocio, CRUD y Exportación) listo para que lo copies y lo pegues en un chat nuevo:

Markdown
Seguimos desarrollando nuestra app móvil personal de control de gastos con **React Native + Expo + TypeScript** y almacenamiento 100 % local en **SQLite (`expo-sqlite`)**, diseñada para Android e iOS, con exportación de `.db` y `.csv` hacia PC para analizar los datos en **Metabase**.

**Regla de trabajo:** Pide confirmación antes de ejecutar o avanzar al siguiente bloque.

**Estado actual (Sesión 1 completada):**

- Proyecto Expo + TypeScript inicializado con `expo-sqlite`, `expo-file-system` y `expo-sharing`.
- Estructura de carpetas: `app/(tabs)/` (Inicio, Historial, Ajustes), `app/nuevo.tsx`, `src/db/`, `src/models/`, `src/services/`, `src/components/`.
- Esquema SQLite (`src/db/schema.ts`) e interfaces TypeScript (`src/models/`) ya creados con las tablas:
  1. `cuentas` (`id`, `nombre`, `tipo`, `saldo_inicial`, `activa`)
  2. `categorias` (`id`, `nombre`, `padre_id`, `tipo` ['gasto'|'ingreso'], `icono`, `color`)
  3. `lugares` (`id`, `nombre`, `categoria_id`, `es_favorito`, `notas`)
  4. `movimientos` (`id`, `tipo` ['gasto'|'ingreso'|'transferencia'], `importe`, `fecha` [YYYY-MM-DD], `hora` [HH:MM opcional], `estado` ['pagado'|'pendiente'], `cuenta_id`, `cuenta_destino_id`, `categoria_id`, `lugar_id` [opcional], `nota`, `recurrente_id`)
  5. `recurrentes` (`id`, `tipo`, `importe`, `cuenta_id`, `categoria_id`, `frecuencia`, `proxima_fecha`, `activa`)
  6. `etiquetas` (`id`, `nombre`) y `movimiento_etiquetas` (`movimiento_id`, `etiqueta_id`), más la Vista SQL para Metabase.

**Objetivo de esta Sesión 2:**
Construir la capa de servicios en `src/services/` (sin tocar aún la interfaz gráfica):

1. `movimientosService.ts`: Crear, editar, borrar y listar movimientos (con soporte para filtros por fecha, cuenta, categoría, lugar y etiquetas) y cálculo de saldos reales por cuenta (teniendo en cuenta `saldo_inicial`, gastos, ingresos, transferencias y el estado `pagado` vs `pendiente`).
2. `catalogosService.ts`: CRUD básico para `cuentas`, `categorias`, `lugares` (ordenando favoritos arriba) y `etiquetas`.
3. `recurrentesService.ts`: Lógica que comprueba al abrir la app si hay gastos/ingresos recurrentes vencidos (`proxima_fecha <= hoy`) y genera los movimientos automáticamente.
4. `exportService.ts`: Exportación del archivo SQLite (`.db`) completo y exportación a `.csv` filtrado por rango de fechas (semanal, mensual o histórico) usando `expo-file-system` y `expo-sharing`.

Vamos bloque a bloque; confirma por cuál servicio empezamos.
Cuando abras el chat nuevo y pegues eso, te iré guiando servicio por servicio pidiéndote confirmación en cada paso. ¡A por ello!

Fase 2 hecha

¡Brutal! Ya tienes toda la lógica de negocio y el motor de exportación funcionando bajo el capó.

Aquí tienes el Contexto Maestro para la Sesión 3 (Interfaz de Usuario, Componentes y Navegación) listo para copiar y pegar en un nuevo chat:

Markdown
Seguimos desarrollando nuestra app móvil personal de control de gastos con **React Native + Expo + TypeScript** y almacenamiento 100 % local en **SQLite (`expo-sqlite`)**, diseñada para Android e iOS, con exportación de `.db` y `.csv` hacia PC para analizar los datos en **Metabase**.

**Regla de trabajo:** Pide confirmación antes de ejecutar o avanzar al siguiente bloque.

**Estado actual (Sesiones 1 y 2 completadas):**

- Proyecto Expo + TypeScript con Expo Router (`app/(tabs)/` y `app/nuevo.tsx`), `expo-sqlite`, `expo-file-system` y `expo-sharing`.
- Capa de datos (`src/db/schema.ts`, `src/models/`) y capa de servicios (`src/services/`) ya implementadas y listas para consumir:
  - `movimientosService.ts` (CRUD, filtros combinados, cálculo de saldos reales y estado `pagado`/`pendiente`).
  - `catalogosService.ts` (CRUD de `cuentas`, `categorias`, `lugares` con favoritos arriba y `etiquetas`).
  - `recurrentesService.ts` (comprobación y generación automática de movimientos vencidos al arrancar).
  - `exportService.ts` (exportación de `.db` y `.csv` por rango de fechas).

**Objetivo de esta Sesión 3:**
Construir toda la interfaz gráfica y experiencia de usuario (UI/UX) cuidando que funcione igual de bien en Android e iOS (manejo de `SafeAreaView` y teclados):

1. **Navegación y Layout (`app/_layout.tsx` y `app/(tabs)/_layout.tsx`):** Inicialización de la DB y ejecución de `recurrentesService` al arrancar; barra inferior con 3 pestañas (`Inicio`, `Historial`, `Ajustes`) y un botón central flotante (`+`) que abre `app/nuevo.tsx` como modal.
2. **Pantalla de Registro Rápido (`app/nuevo.tsx`) + Componentes (`src/components/`):** Selector superior (*Gasto / Ingreso / Transferencia*), teclado numérico limpio, selectores visuales de **Cuenta**, **Categoría/Subcategoría**, **Lugar / Sitio de confianza** (opcional, mostrando favoritos primero y opción de crear lugar al vuelo), **Fecha y Hora** (hora opcional), **Estado** (`pagado`/`pendiente`), **Etiquetas** y **Nota**.
3. **Pantalla de Inicio (`app/(tabs)/index.tsx`):** Balance total, tarjetas de saldo por cuenta, resumen rápido del mes (gastos vs ingresos) y últimos movimientos.
4. **Pantalla de Historial (`app/(tabs)/historial.tsx`):** Listado cronológico con barra de búsqueda y filtros combinables (por mes, cuenta, categoría, lugar, etiqueta o estado `pendiente`) con opción de editar o borrar.
5. **Pantalla de Ajustes y Exportación (`app/(tabs)/ajustes.tsx`):** Gestión rápida de Cuentas, Categorías, Lugares favoritos, Recurrentes y botones directos para exportar `.db` o `.csv` (esta semana, este mes o histórico completo).

Vamos pantalla por pantalla; confirma por cuál empezamos (recomiendo arrancar por el punto 1: Navegación y arranque).
Cuando abras el nuevo chat y pegues el bloque, arrancamos con la interfaz.

Listo

¡Ya tienes toda la app móvil lista! Ahora toca la guinda del pastel: conectar esos datos en el PC para explotarlos visualmente.

Aquí tienes el Contexto Maestro para la Sesión 4 (Conexión con Metabase, Consultas SQL y Dashboards) listo para copiar y pegar en el nuevo chat:

Markdown
Hemos terminado de construir la app móvil personal de control de gastos con **React Native + Expo + TypeScript** y **SQLite (`expo-sqlite`)**, incluyendo el módulo de exportación de archivos `.db` (SQLite) y `.csv` hacia PC.

**Regla de trabajo:** Pide confirmación antes de ejecutar o avanzar al siguiente bloque.

**Estructura de datos que exporta la app (SQLite `.db`):**

1. `cuentas` (`id`, `nombre`, `tipo`, `saldo_inicial`, `activa`)
2. `categorias` (`id`, `nombre`, `padre_id`, `tipo` ['gasto'|'ingreso'], `icono`, `color`)
3. `lugares` (`id`, `nombre`, `categoria_id`, `es_favorito`, `notas`) — Sitios concretos y de confianza.
4. `movimientos` (`id`, `tipo` ['gasto'|'ingreso'|'transferencia'], `importe`, `fecha` [YYYY-MM-DD], `hora` [HH:MM opcional], `estado` ['pagado'|'pendiente'], `cuenta_id`, `cuenta_destino_id`, `categoria_id`, `lugar_id` [opcional], `nota`, `recurrente_id`)
5. `recurrentes` (`id`, `tipo`, `importe`, `cuenta_id`, `categoria_id`, `frecuencia`, `proxima_fecha`, `activa`)
6. `etiquetas` (`id`, `nombre`) y `movimiento_etiquetas` (`movimiento_id`, `etiqueta_id`), además de una Vista SQL consolidada ya creada en el `.db`.

**Objetivo de esta Sesión 4 (Metabase en PC):**

1. **Flujo de actualización de datos:** Configurar cómo conectar el archivo `.db` exportado a Metabase (por ejemplo, montando una carpeta local en Docker o reemplazando el archivo `.db` semanal/mensualmente sin perder los dashboards ni preguntas guardadas).
2. **Consultas SQL clave (Questions):** Crear consultas listas para filtrar y responder preguntas concretas, incluyendo:
   - Frecuencia y gasto total por lugar específico (ej. *"cuántas veces he tomado vino o ido a X sitio y cuánto me he gastado"*).
   - Distribución de gastos por categoría/subcategoría y por cuenta.
   - Análisis por franjas horarias (usando el campo opcional `hora`) y días de la semana.
   - Control de movimientos `pendiente` vs `pagado` y evolución mensual de ahorro.
3. **Diseño del Dashboard maestro:** Organizar las tarjetas, filtros globales en Metabase (por rango de fechas, cuenta, categoría, lugar y etiqueta) y visualizaciones recomendadas.

Vamos paso a paso; confirma si empezamos por el punto 1 (cómo montar/actualizar el archivo `.db` en tu entorno de Metabase sin romper los dashboards).
Cuando abras ese último chat y lo pegues, cerramos el círculo completo de tu sistema. ¡Enhorabuena por sacarlo adelante tan rápido!

Dame un prompt para abrir en otra sesión para que me diseñe diferentes interfaces para tener distintas opciones y poder en futuro suponiendo que me rente cambiarlo. Igual tengo opcion de hacerla yo con metabase?

Sobre tu pregunta de Metabase: sí puedes montar la visualización allí, pero con un matiz importante. Metabase está pensado para analítica y dashboards en escritorio/tablet (no es una app móvil para apuntar un gasto en 3 segundos en la caja del súper), pero tiene dos funciones que te vienen al pelo para tener una "interfaz web de control" sin programar un frontend entero:

Dashboards interactivos en el navegador del móvil: Puedes acceder a tu Metabase local (o montado en un servidor casero/VPS) desde Safari o Chrome en el teléfono y consultar tus paneles.

Actions (Acciones de Metabase): Si en lugar de SQLite usaras una base de datos como PostgreSQL o MySQL, Metabase permite crear botones y formularios simples que ejecutan INSERT o UPDATE en la base de datos. Con SQLite solo permite lectura, así que para registrar gastos desde el móvil tu app en Expo sigue siendo la mejor opción.

Para explorar distintos estilos visuales para tu app móvil y dejar preparada una arquitectura de temas intercambiables (para que en el futuro cambiar de look sea tocar un archivo y no reescribir pantallas), abre un nuevo chat y pega este prompt:

Markdown
Estamos desarrollando una app móvil personal de control de gastos en **React Native + Expo + TypeScript** (`expo-router`, `expo-sqlite`) para Android e iOS. Ya tenemos la base de datos, los servicios y la funcionalidad base construida.

**Regla de trabajo:** Pide confirmación antes de ejecutar o avanzar al siguiente bloque.

**Pantallas y componentes actuales que deben mantenerse intactos a nivel funcional:**

1. `app/(tabs)/index.tsx` (Inicio): Balance total, desglose de saldo por cuenta (Efectivo, Débito, Crédito, Bizum), resumen mensual (gastos vs ingresos) y últimos movimientos.
2. `app/nuevo.tsx` (Registro rápido): Selector superior (*Gasto / Ingreso / Transferencia*), teclado numérico custom, selectores de Cuenta, Categoría/Subcategoría, Lugar/Sitio de confianza (favoritos), Fecha y Hora opcional, Estado (`pagado`/`pendiente`), Etiquetas y Nota.
3. `app/(tabs)/historial.tsx` (Historial): Lista cronológica con buscador y filtros combinados.
4. `app/(tabs)/ajustes.tsx` (Ajustes): Gestión de catálogos, recurrentes y exportación de `.db` y `.csv`.

**Objetivo de esta sesión (Sistema de Temas e Interfaces Alternativas):**

1. **Arquitectura desacoplada (`src/theme/`):** Diseñar un sistema de *Design Tokens* (colores, tipografías, radios de borde, espaciados y sombras) en TypeScript con un `ThemeContext` para poder cambiar el diseño completo de la app en el futuro sin modificar la lógica ni las pantallas.
2. **Propuesta de 3 direcciones visuales distintas:**
   - **Opción A (Minimalista / Ultra-rápida):** Estilo limpio tipo *Revolut / Apple Finance*, máximo contraste y cero distracciones para apuntar en 2 segundos.
   - **Opción B (Dark Mode / Terminal / Industrial):** Fondo oscuro profundo, acentos neón o en tonos esmeralda y rojo intenso, tipografía monoespaciada para importes y estética técnica.
   - **Opción C (Bento / Modular):** Tarjetas compactas tipo cuadrícula con jerarquía visual muy marcada por colores de categoría y micro-indicadores.
3. Generar la comparativa visual (o mockups/previsualizaciones) y los archivos base del sistema de temas (`theme.ts` y `ThemeProvider.tsx`) para dejar lista la estructura intercambiables.

Empieza presentándome las 3 propuestas visuales detalladas (paleta hex, tipografía, distribución de elementos clave) y pide confirmación antes de escribir código o generar imágenes de muestra.
¿Quieres que ajustemos algún estilo concreto en esas opciones del prompt antes de que abras la sesión?

entonces voy a integrar todo enclaude a ver que tal lo has hecho, me ha recomendado que cree un proyecto con tus respuestas y prompts:Nombre

Control de Gastos

Descripción

App personal de control de gastos en TypeScript, generada inicialmente por Gemini. Fase actual: integrar el código en un repo y revisarlo a fondo antes de seguir desarrollando.

Instrucciones del proyecto

Contexto:

- App de control de gasto personal escrita en TypeScript.

- Todo el código inicial lo generó Gemini como prueba de rendimiento de esa IA. Partimos de la sospecha de que tiene fallos serios: trátalo como código heredado de calidad desconocida, no como algo fiable.

- El repositorio git es la fuente de verdad. El primer commit es el código de Gemini sin tocar, para poder comparar siempre lo original con lo corregido.

Cómo trabajar:

- Primero revisar, después cambiar. Ninguna reescritura grande sin que yo apruebe antes el plan.

- Clasifica cada problema por gravedad (crítico / importante / menor) y apúntalo en docs/revision.md con su estado (pendiente / arreglado / descartado).

- Fíjate sobre todo en: errores de lógica con el dinero (redondeos, decimales, totales), tipado débil (any, casts innecesarios), validación de datos, persistencia, seguridad, estructura del proyecto y tests.

- Cambios mínimos y quirúrgicos: cada línea cambiada tiene que tener un motivo.

- Usa los tests del repo cuando existan. Si no hay, propón añadirlos antes de arreglar.

- Nada de commit, push ni merge sin que te lo pida.

- Al final de cada sesión, deja actualizado docs/revision.md con el punto en el que quedamos, para retomarlo en otra sesión sin perder contexto.

Idioma: respóndeme en español; el código, los nombres y los commits, en inglés. //Modificarias algo? necesitare archivos .md para pasarle y que entienda todo btw

El planteamiento de auditoría ("código heredado de calidad desconocida", primer commit intacto como referencia y cambios quirúrgicos) es muy sólido para que Claude actúe como un revisor estricto y no se ponga a reescribir todo por capricho.

Sin embargo, tal y como están las instrucciones ahora mismo, hay un choque directo con la arquitectura de nuestra app (los nombres de tablas y columnas están en español, y la última línea pide todo el código y nombres en inglés), además de faltar contexto técnico clave del stack. Si no lo aclaras, Claude marcará medio esquema SQLite como "error de naming" y querrá refactorizar todo.

1. Ajustes recomendados a las Instrucciones del Proyecto
Te propongo añadir/matizar estos 4 puntos en tus instrucciones:

Especificar el stack real: Indicar explícitamente que es React Native + Expo + TypeScript (expo-router) + expo-sqlite, 100 % offline/local para Android e iOS, con exportación .db/.csv hacia Metabase en PC. Si no lo dices, puede asumir que es una web en Node/React o sugerir librerías incompatibles con Expo.

Resolver la regla de idioma (Español vs. Inglés): En las sesiones anteriores definimos las tablas (cuentas, movimientos, lugares...) y parte del dominio en español. Aclara si quieres mantener el dominio y la DB en español (y que solo los commits y código nuevo vayan en inglés) o si quieres migrar todo el naming de código/DB a inglés en una fase controlada.

Foco específico de SQLite y Expo: Añadir a la lista de revisión el manejo de transacciones SQLite, claves foráneas (PRAGMA foreign_keys = ON;), formato de fechas/horas opcionales (YYYY-MM-DD / HH:MM) y compatibilidad de expo-file-system / expo-sharing entre Android e iOS.

Límite de alcance en tests: En React Native + Expo, montar tests de UI completos desde cero puede consumir mucho contexto. Pídele priorizar tests unitarios con Jest para la capa pura (services/, cálculos de saldos, recurrentes, parsers CSV y redondeos de céntimos).

1. Archivos .md que conviene crear en el repo
Para no gastar contexto explicándole el proyecto en cada chat de Claude (o si usas Claude Code en local), crea una carpeta docs/ en la raíz del repositorio con estos 3 archivos Markdown:

A. docs/architecture.md (El mapa técnico)
Un resumen corto de lo que ya existe para que entienda las decisiones tomadas:

Stack: Expo SDK, TypeScript strict, expo-router, expo-sqlite, expo-file-system, expo-sharing.

Estructura de carpetas (app/(tabs)/, app/nuevo.tsx, src/db/, src/models/, src/services/, src/components/, src/theme/).

Esquema exacto de las 7 tablas (cuentas, categorias, lugares, movimientos, recurrentes, etiquetas, movimiento_etiquetas) + la Vista SQL para Metabase.

Decisiones de negocio: divisa única implícita (EUR), hora opcional en movimientos, estado (pagado/pendiente), lugares favoritos ("sitios de confianza") y automatización de recurrentes al arrancar.

B. docs/revision.md (El tablero vivo de auditoría)
Ya lo mencionas en tus instrucciones; déjalo creado desde el commit 1 con la plantilla vacía para que Claude solo tenga que rellenarlo:

Markdown

# Registro de Auditoría y Revisión

## Estado actual

- **Última sesión:** Inicialización del repositorio.
- **Siguiente paso:** Revisar esquema SQLite (`src/db/schema.ts`) y capa de servicios (`src/services/`).

## Hallazgos

| ID | Gravedad | Archivo / Módulo | Descripción del problema | Estado |
| :--- | :--- | :--- | :--- | :--- |
| - | - | - | Sin hallazgos registrados aún | - |
C. CLAUDE.md (en la raíz del proyecto, opcional pero muy útil)
Si vas a abrir el repo en local con Claude Code (terminal), Claude Code lee automáticamente cualquier archivo llamado CLAUDE.md en la raíz al arrancar. Ahí puedes pegar directamente tus Instrucciones del proyecto más un enlace a docs/architecture.md y docs/revision.md.

Versión pulida de las Instrucciones del Proyecto (lista para pegar)
Markdown
Contexto:

- App móvil personal de control de gastos offline-first escrita en TypeScript con React Native + Expo (`expo-router`) y persistencia local en SQLite (`expo-sqlite`) para Android e iOS, con exportación `.db` y `.csv` hacia PC (Metabase).
- El código inicial fue generado por otra IA (Gemini) como prueba de rendimiento. Trátalo como código heredado de calidad desconocida: verifica todo antes de darlo por válido.
- El repositorio git es la fuente de verdad. El primer commit contiene el código original sin modificar para poder hacer diff en cualquier momento.
- Consulta `docs/architecture.md` para conocer el diseño acordado y `docs/revision.md` para el estado de la auditoría.

Cómo trabajar:

- Primero revisar, después cambiar. Ninguna reescritura grande sin que yo apruebe antes el plan.
- Clasifica cada problema por gravedad (crítico / importante / menor) y apúntalo en `docs/revision.md` con su estado (pendiente / arreglado / descartado).
- Fíjate sobre todo en:
  1. Lógica financiera: precisión decimal con dinero (evitar errores de punto flotante JS, manejo de céntimos), cálculo de saldos reales, transferencias entre cuentas y movimientos `pendiente` vs `pagado`.
  2. Persistencia SQLite: `PRAGMA foreign_keys`, transacciones atómicas, manejo de campos opcionales (`hora`, `lugar_id`), migraciones seguras y consistencia de la Vista SQL para Metabase.
  3. Tipado estricto: eliminar `any`, casts inseguros y validar entradas de usuario.
  4. Compatibilidad multiplataforma: diferencias Android/iOS en `expo-file-system`, `expo-sharing`, teclados y `SafeAreaView`.
- Cambios mínimos y quirúrgicos: cada línea cambiada debe tener un motivo claro.
- Tests: prioriza tests unitarios (Jest) para la lógica de negocio en `src/services/` (saldos, recurrentes, exportación) antes de tocar código complejo.
- Nada de `git commit`, `push` ni `merge` sin que te lo pida.
- Al final de cada sesión, actualiza `docs/revision.md` con el punto exacto en el que quedamos para retomarlo en otra sesión sin perder contexto.

Idioma y convenciones:

- Respóndeme siempre en español.
- Los mensajes de commit en inglés (Conventional Commits).
- El esquema actual de SQLite y modelos usa nombres de dominio en español (`cuentas`, `movimientos`, `lugares`, etc.): respétalos salvo que acordemos explícitamente una refactorización de naming.
Si quieres, te redacto ahora mismo el contenido completo de docs/architecture.md basado en todo lo que definimos en las fases anteriores para que solo tengas que guardarlo en tu carpeta docs/.

redactame todos los .md necesarios y dame el prompt para cada una delas 4 conversaciones para que me den sus .md

Aquí tienes los 3 archivos .md base listos para guardar en tu repositorio (puedes ponerlos antes o justo después del primer commit) y los 4 prompts específicos para lanzar en cada una de tus conversaciones de Gemini para que cada sesión documente exactamente lo que generó en su propio .md de auditoría.

Parte 1: Archivos .md base del repositorio

1. CLAUDE.md (en la raíz del repositorio)
Nota: Si usas Claude Code en local, leerá este archivo automáticamente al iniciar.

Markdown

# CLAUDE.md — Control de Gastos Personal

## Contexto del Proyecto

- App móvil personal de control de gastos offline-first escrita en **TypeScript** con **React Native + Expo (`expo-router`)** y persistencia local en **SQLite (`expo-sqlite`)** para Android e iOS, con exportación `.db` y `.csv` hacia PC (**Metabase**).
- El código inicial fue generado por otra IA (Gemini) como prueba de rendimiento. Trátalo como código heredado de calidad desconocida: verifica todo antes de darlo por válido.
- El repositorio git es la fuente de verdad. El primer commit contiene el código original sin modificar para poder hacer `git diff` en cualquier momento.
- Documentación de referencia en `docs/`:
  - `docs/architecture.md`: Arquitectura global, esquema SQLite y reglas de negocio.
  - `docs/revision.md`: Tablero vivo de hallazgos, gravedad y progreso de auditoría.
  - `docs/session-1-db.md`, `docs/session-2-services.md`, `docs/session-3-ui.md`, `docs/session-4-metabase.md`: Detalle técnico de lo implementado en cada fase.

## Reglas de Trabajo

1. **Primero revisar, después cambiar.** Ninguna reescritura grande sin aprobación previa del plan.
2. **Clasificación de hallazgos:** Apunta cada problema en `docs/revision.md` con gravedad (`crítico` / `importante` / `menor`) y estado (`pendiente` / `arreglado` / `descartado`).
3. **Foco prioritario de auditoría:**
   - **Lógica financiera:** Precisión decimal con dinero (evitar errores de punto flotante JS, manejo de céntimos), cálculo de saldos reales, transferencias entre cuentas y movimientos `pendiente` vs `pagado`.
   - **Persistencia SQLite:** `PRAGMA foreign_keys = ON;`, transacciones atómicas, manejo de campos opcionales (`hora`, `lugar_id`), migraciones seguras y consistencia de la Vista SQL para Metabase.
   - **Tipado estricto:** Eliminar `any`, casts inseguros y validar entradas de usuario.
   - **Compatibilidad multiplataforma:** Diferencias Android/iOS en `expo-file-system`, `expo-sharing`, teclados y `SafeAreaView`.
4. **Cambios mínimos y quirúrgicos:** Cada línea modificada debe tener un motivo claro y trazable.
5. **Tests:** Prioriza tests unitarios (Jest) para la lógica pura en `src/services/` (saldos, recurrentes, exportación) antes de refactorizar lógica compleja.
6. **Control de Git:** Nada de `git commit`, `push` ni `merge` sin orden explícita del usuario.
7. **Cierre de sesión:** Al terminar cada sesión, actualiza `docs/revision.md` con el punto exacto en el que quedamos.

## Idioma y Convenciones

- **Conversación:** Siempre en español.
- **Commits:** En inglés siguiendo *Conventional Commits* (`feat:`, `fix:`, `refactor:`, `test:`, `docs:`).
- **Naming del dominio:** El esquema actual de SQLite y modelos usa nombres en español (`cuentas`, `movimientos`, `lugares`, etc.). Respétalos salvo que se acuerde explícitamente una refactorización global.

2. docs/architecture.md (en la carpeta docs/)
Markdown

# Arquitectura del Proyecto — App Control de Gastos

## 1. Stack Tecnológico

- **Framework:** React Native + Expo SDK (TypeScript strict)
- **Navegación:** Expo Router (`app/(tabs)/` + modal `app/nuevo.tsx`)
- **Base de datos local:** SQLite (`expo-sqlite`), 100 % offline en el dispositivo (Android e iOS)
- **Exportación a PC:** `expo-file-system` + `expo-sharing` (archivos `.db` completos y `.csv` filtrados)
- **Analítica externa:** Metabase en PC conectando directamente el `.db` exportado

## 2. Estructura de Carpetas

```text
gastos-app/
├── app/
│   ├── _layout.tsx           # Inicialización DB, ejecución de recurrentes y stack raíz
│   ├── nuevo.tsx             # Modal de registro rápido (+)
│   └── (tabs)/
│       ├── _layout.tsx       # Barra inferior (Inicio, Historial, Ajustes + botón central)
│       ├── index.tsx         # Dashboard: balance total, tarjetas por cuenta, últimos movimientos
│       ├── historial.tsx     # Listado cronológico con búsqueda y filtros combinados
│       └── ajustes.tsx       # Catálogos (cuentas, categorías, lugares), recurrentes y exportación
├── src/
│   ├── db/                   # Conexión expo-sqlite, DDL, índices, seeds y vista Metabase
│   ├── models/               # Interfaces y tipos TypeScript del dominio
│   ├── services/             # Lógica de negocio (movimientos, catálogos, recurrentes, exportación)
│   ├── components/           # Componentes UI reutilizables (teclado numérico, selectores)
│   └── theme/                # Design tokens y temas intercambiables (minimalista / dark)
└── docs/                     # Documentación de arquitectura y auditoría
3. Esquema SQLite
Divisa: Única implícita (EUR), sin columna de moneda.

Tablas:

cuentas (id, nombre, tipo, saldo_inicial, activa)

categorias (id, nombre, padre_id, tipo ['gasto'|'ingreso'], icono, color)

lugares (id, nombre, categoria_id, es_favorito, notas) — Sitios concretos y de confianza.

movimientos (id, tipo ['gasto'|'ingreso'|'transferencia'], importe, fecha [YYYY-MM-DD], hora [HH:MM opcional/nullable], estado ['pagado'|'pendiente'], cuenta_id, cuenta_destino_id, categoria_id, lugar_id [opcional/nullable], nota, recurrente_id)

recurrentes (id, tipo, importe, cuenta_id, categoria_id, frecuencia, proxima_fecha, activa)

etiquetas (id, nombre)

movimiento_etiquetas (movimiento_id, etiqueta_id)

Vista SQL para Metabase: Vista consolidada que cruza movimientos con cuentas (origen y destino), categorias (y categoría padre) y lugares para evitar JOINs manuales al analizar en PC.

4. Reglas de Negocio Clave
Cálculo de saldos: saldo_inicial + ingresos pagado - gastos pagado + transferencias entrantes pagado - transferencias salientes pagado. Los movimientos pendiente no alteran el saldo real disponible hasta marcarse como pagado.

Recurrentes: Al abrir la app, se comprueban registros activos con proxima_fecha <= hoy, se insertan los movimientos correspondientes y se recalcula la siguiente proxima_fecha.

Lugares de confianza: En el selector de registro aparecen primero los marcados con es_favorito = 1 y se permite crear nuevos al vuelo.


---

#### 3. `docs/revision.md` (en la carpeta `docs/`)

```markdown
# Registro de Auditoría y Revisión

## Estado Actual
- **Última sesión:** Creación del repositorio y carga del código base (commit inicial).
- **Fase actual:** Auditoría estática y revisión de lógica crítica antes de modificar código.
- **Siguiente paso:** Revisar `src/db/` (esquema, transacciones y precisión numérica) y `src/services/` (cálculo de saldos y recurrentes).

## Hallazgos

| ID | Gravedad | Archivo / Módulo | Descripción del problema | Estado |
| :--- | :--- | :--- | :--- | :--- |
| - | - | - | Sin hallazgos registrados aún | - |
Parte 2: Prompts para las 4 conversaciones de Gemini
Copia y pega cada prompt al final de la conversación correspondiente de Gemini para que cada sesión genere su propio informe técnico en Markdown listo para guardar en docs/:

Prompt para el Chat 1 (docs/session-1-db.md)
Markdown
Necesito que generes el contenido completo de un archivo Markdown llamado `docs/session-1-db.md` para documentar todo lo que construimos en esta Sesión 1 (Base de datos y Modelos) de cara a una auditoría técnica en otro repositorio.

Incluye de forma estructurada y concisa:
1. **Dependencias instaladas y configuración** (versiones o paquetes clave de Expo, TypeScript y `expo-sqlite`).
2. **Archivos creados/modificados** en esta sesión (`src/db/...` y `src/models/...`) con un resumen de qué hace cada uno.
3. **Decisiones técnicas tomadas** en el esquema SQLite (tipos de datos elegidos para `importe`, `fecha`, `hora` opcional, claves foráneas, índices y la definición exacta de la Vista SQL para Metabase).
4. **Posibles puntos débiles o riesgos** a revisar en esta capa (por ejemplo: redondeos decimales, `PRAGMA foreign_keys`, migraciones o tipos anulables).

Entrégame el resultado dentro de un único bloque de código Markdown listo para copiar y pegar.
Prompt para el Chat 2 (docs/session-2-services.md)
Markdown
Necesito que generes el contenido completo de un archivo Markdown llamado `docs/session-2-services.md` para documentar todo lo que construimos en esta Sesión 2 (Servicios, Lógica de Negocio y Exportación) de cara a una auditoría técnica.

Incluye de forma estructurada y concisa:
1. **Archivos creados** en `src/services/` (`movimientosService.ts`, `catalogosService.ts`, `recurrentesService.ts`, `exportService.ts`, etc.) y sus métodos principales.
2. **Lógica financiera y reglas implementadas:** Cómo se calculan exactamente los saldos por cuenta (manejo de transferencias, signos y estado `pagado` vs `pendiente`) y cómo se gestionan los decimales/redondeos.
3. **Automatización de recurrentes:** Cómo detecta movimientos vencidos al arrancar y cómo actualiza `proxima_fecha` (incluyendo casos límite como fin de mes).
4. **Mecanismo de exportación (`.db` y `.csv`):** Rutas de archivo usadas en `expo-file-system` y comportamiento en Android vs iOS.
5. **Posibles puntos débiles o edge cases** en esta capa que convenga cubrir con tests unitarios.

Entrégame el resultado dentro de un único bloque de código Markdown listo para copiar y pegar.
Prompt para el Chat 3 (docs/session-3-ui.md)
Markdown
Necesito que generes el contenido completo de un archivo Markdown llamado `docs/session-3-ui.md` para documentar todo lo que construimos en esta Sesión 3 (Interfaz de Usuario, Componentes y Navegación) de cara a una auditoría técnica.

Incluye de forma estructurada y concisa:
1. **Estructura de rutas y navegación** (`app/_layout.tsx`, `app/(tabs)/_layout.tsx`, `app/nuevo.tsx` y pestañas) y ciclo de inicialización de la base de datos al arrancar la app.
2. **Flujo de datos y estado en pantallas:** Cómo se refrescan los datos entre pantallas tras crear/editar/borrar un movimiento o cambiar su estado `pagado`/`pendiente`.
3. **Componentes clave** (`src/components/`): Teclado numérico, validación del importe antes de guardar, selector de lugares favoritos ("sitios de confianza") y selector opcional de `hora`.
4. **Consideraciones Android vs iOS** implementadas (`SafeAreaView`, `KeyboardAvoidingView`, modales y compartir archivos) y posibles puntos de mejora en UX o rendimiento.

Entrégame el resultado dentro de un único bloque de código Markdown listo para copiar y pegar.
Prompt para el Chat 4 (docs/session-4-metabase.md)
Markdown
Necesito que generes el contenido completo de un archivo Markdown llamado `docs/session-4-metabase.md` para documentar toda la integración con Metabase definida en esta Sesión 4.

Incluye de forma estructurada y concisa:
1. **Flujo operativo PC ↔ Móvil:** Cómo se monta y actualiza el archivo `.db` exportado en Metabase (rutas, Docker o volumen local) sin perder las preguntas ni dashboards guardados.
2. **Consultas SQL de referencia:** Las queries SQL exactas creadas en esta sesión (análisis por lugar/sitio de confianza, franjas horarias con `hora`, categorías, evolución mensual y control de `pendiente` vs `pagado`).
3. **Estructura del Dashboard maestro:** Tarjetas, visualizaciones y filtros globales configurados en Metabase.
4. **Dependencias con el esquema SQLite:** Qué columnas o vistas de `src/db/schema.ts` no se pueden renombrar sin romper estas consultas de Metabase.

Entrégame el resultado dentro de un único bloque de código Markdown listo para copiar y pegar.



