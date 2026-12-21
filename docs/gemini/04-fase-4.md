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

1. **Diseño del Dashboard maestro:** Organizar las tarjetas, filtros globales en Metabase (por rango de fechas, cuenta, categoría, lugar y etiqueta) y visualizaciones recomendadas.

Vamos paso a paso; confirma si empezamos por el punto 1 (cómo montar/actualizar el archivo `.db` en tu entorno de Metabase sin romper los dashboards).

Con la estructura de datos de SQLite lista (incluyendo lugares, etiquetas y la vista consolidada), pasamos de la captura de datos en móvil al análisis en Metabase.

Para arrancar el Punto 1: Flujo de actualización de datos (Docker + SQLite) sin perder tus dashboards ni preguntas guardadas al reemplazar el archivo .db, necesitamos alinear dos detalles técnicos rápidos de tu entorno actual:

Sistema operativo en el PC donde corres Docker (Windows, Linux o macOS) y si ya tienes un contenedor de Metabase levantado o un archivo docker-compose.yml en uso.

Ruta local donde vas a guardar o sincronizar el archivo .db exportado desde el móvil (por ejemplo, una carpeta compartida tipo ~/metabase-data/gastos/ o C:\metabase\gastos\).

¿Confirmas estos datos para darte la configuración exacta del volumen Docker y los pasos de conexión inicial en Metabase?

Si

Para el Punto 1: Flujo de actualización de datos (Docker + SQLite), aplicaremos la configuración estándar para un entorno con Docker en PC (Windows/Linux) manteniendo tus dashboards y consultas intactas cada vez que reemplaces el archivo .db.

Por qué no se pierden tus dashboards al actualizar el .db
Metabase separa internamente dos cosas:

Su base de datos de aplicación (interna): Guarda tus usuarios, dashboards, preguntas SQL, filtros y configuración de metadatos. Si la persistes en un volumen propio, nunca se borra al reiniciar o actualizar contenedores.

Tu base de datos de origen (gastos.db): Es solo una fuente de lectura. Mientras el nuevo archivo .db conserve el mismo nombre, la misma ruta dentro del contenedor y los mismos nombres de tablas/columnas, Metabase conserva todas las preguntas y gráficos intactos.

Paso 1.1: Estructura de carpetas y montaje en Docker
Crea una carpeta dedicada en tu PC (por ejemplo metabase-gastos) con dos subcarpetas: una para el estado interno de Metabase y otra exclusivamente para tu archivo .db exportado.

En Windows (PowerShell):

PowerShell
mkdir C:\metabase-gastos\mb-internal, C:\metabase-gastos\sqlite-data
En Linux:

Bash
mkdir -p ~/metabase-gastos/mb-internal ~/metabase-gastos/sqlite-data
Copia tu archivo exportado dentro de sqlite-data con un nombre fijo, por ejemplo: gastos.db.

Si levantas el contenedor con docker-compose.yml (recomendado para no recordar flags largos), usa esta configuración:

YAML

Tree

Código

services
:

Copy path

metabase
:

Copy path
image
:
metabase/metabase:latest

Copy path
container_name
:
metabase-gastos

Copy path

ports
:
1 elemento

Copy path

environment
:
1 key

Copy path

volumes
:
2 elementos

Copy path
restart
:
unless-stopped

Copy path
(Si ya tienes un contenedor de Metabase corriendo para otros proyectos, basta con añadir -v /ruta/a/sqlite-data:/datos-app al comando docker run o agregar esa línea bajo volumes: en tu docker-compose.yml actual y ejecutar docker compose up -d).

Paso 1.2: Conectar gastos.db en Metabase
Entra en <http://localhost:3000>.

Ve a Configuración (engranaje arriba a la derecha) → Configuración de administrador → Bases de datos → Añadir base de datos.

Rellena los campos así:

Tipo de base de datos: SQLite

Nombre para mostrar: Control de Gastos

Nombre de archivo: /datos-app/gastos.db (debe ser la ruta interna del contenedor, no la de Windows/Linux).

Haz clic en Guardar. Metabase escaneará las tablas (cuentas, categorias, lugares, movimientos, recurrentes, etiquetas, movimiento_etiquetas) y tu vista consolidada.

Paso 1.3: Protocolo seguro para actualizar el .db (semanal o mensual)
Regla clave con SQLite: Si la app móvil usa modo WAL (PRAGMA journal_mode = WAL), SQLite genera a veces archivos temporales .db-wal y .db-shm junto al .db. Al exportar desde la app, asegúrate de copiar solo el archivo .db cerrado/consolidado y de que no queden archivos .db-wal viejos en la carpeta sqlite-data de tu PC.

Cada vez que exportes una nueva versión desde el móvil:

Sobrescribe el archivo sqlite-data/gastos.db en tu PC manteniendo exactamente el mismo nombre (gastos.db).

En Metabase, ve a Configuración de administrador → Bases de datos → Control de Gastos y pulsa Sincronizar esquema de base de datos ahora (y Volver a escanear valores de campo ahora si añadiste nuevos lugares, categorías o etiquetas para que aparezcan en los desplegables de los filtros).

Refresca tu dashboard; todos los gráficos leerán los nuevos movimientos automáticamente.

¿Confirmas si te queda claro este flujo o si necesitas ajustar alguna ruta de tu entorno antes de pasar al Punto 2: Consultas SQL clave (Questions)?
