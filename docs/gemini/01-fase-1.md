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

Arrancamos directamente con el Bloque 1: comandos de inicialización, el esquema SQLite (src/db/schema.ts) con claves foráneas, índices y la vista optimizada para Metabase, y las interfaces TypeScript (src/models/index.ts).

1. Inicialización del proyecto (Terminal)
Ejecuta estos comandos en la carpeta donde alojes tus proyectos:

Bash

# 1. Crear proyecto Expo con plantilla TypeScript + Expo Router

npx create-expo-app@latest control-gastos --template default@sdk-52
cd control-gastos

# 2. Instalar dependencias nativas de almacenamiento local y exportación

npx expo install expo-sqlite expo-file-system expo-sharing

# 3. Crear estructura de carpetas acordada

mkdir -p src/db src/models src/services src/components
2. Modelos e Interfaces (src/models/index.ts)
TypeScript
export type TipoCuenta = 'efectivo' | 'banco' | 'tarjeta' | 'ahorro' | 'otro';
export type TipoCategoria = 'gasto' | 'ingreso';
export type TipoMovimiento = 'gasto' | 'ingreso' | 'transferencia';
export type EstadoMovimiento = 'pagado' | 'pendiente';
export type FrecuenciaRecurrente = 'diaria' | 'semanal' | 'mensual' | 'anual';

export interface Cuenta {
  id: number;
  nombre: string;
  tipo: TipoCuenta;
  saldo_inicial: number;
  activa: number; // 1 = true, 0 = false (SQLite boolean)
}

export interface Categoria {
  id: number;
  nombre: string;
  padre_id: number | null;
  tipo: TipoCategoria;
  icono: string | null;
  color: string | null;
}

export interface Lugar {
  id: number;
  nombre: string;
  categoria_id: number | null;
  es_favorito: number; // 1 = true, 0 = false
  notas: string | null;
}

export interface Recurrente {
  id: number;
  tipo: TipoMovimiento;
  importe: number;
  cuenta_id: number;
  categoria_id: number | null;
  frecuencia: FrecuenciaRecurrente;
  proxima_fecha: string; // YYYY-MM-DD
  activa: number; // 1 = true, 0 = false
}

export interface Movimiento {
  id: number;
  tipo: TipoMovimiento;
  importe: number;
  fecha: string; // YYYY-MM-DD
  hora: string | null; // HH:MM
  estado: EstadoMovimiento;
  cuenta_id: number;
  cuenta_destino_id: number | null; // Solo para tipo === 'transferencia'
  categoria_id: number | null;
  lugar_id: number | null;
  nota: string | null;
  recurrente_id: number | null;
}

export interface Etiqueta {
  id: number;
  nombre: string;
}

export interface MovimientoEtiqueta {
  movimiento_id: number;
  etiqueta_id: number;
}

// Interfaz auxiliar para lecturas enriquecidas en UI o exportación CSV
export interface MovimientoDetalle extends Movimiento {
  cuenta_nombre: string;
  cuenta_destino_nombre: string | null;
  categoria_nombre: string | null;
  categoria_padre_nombre: string | null;
  lugar_nombre: string | null;
  lugar_favorito: number | null;
  etiquetas: string | null; // Concatenadas por coma
}
3. Esquema SQLite y Vista para Metabase (src/db/schema.ts)
Incluye PRAGMA foreign_keys = ON;, restricciones CHECK para blindar los valores permitidos desde SQL, índices en columnas de filtrado frecuente (fecha, categoria_id, lugar_id, cuenta_id) y la vista v_movimientos_metabase con las etiquetas agrupadas mediante GROUP_CONCAT para que no necesites hacer JOIN manuales al analizar en PC.

TypeScript
export const SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS cuentas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE,
  tipo TEXT NOT NULL DEFAULT 'banco',
  saldo_inicial REAL NOT NULL DEFAULT 0,
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1))
);

CREATE TABLE IF NOT EXISTS categorias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  padre_id INTEGER NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('gasto', 'ingreso')),
  icono TEXT NULL,
  color TEXT NULL,
  FOREIGN KEY (padre_id) REFERENCES categorias(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS lugares (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE,
  categoria_id INTEGER NULL,
  es_favorito INTEGER NOT NULL DEFAULT 0 CHECK (es_favorito IN (0, 1)),
  notas TEXT NULL,
  FOREIGN KEY (categoria_id) REFERENCES categorias(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS recurrentes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL CHECK (tipo IN ('gasto', 'ingreso', 'transferencia')),
  importe REAL NOT NULL CHECK (importe > 0),
  cuenta_id INTEGER NOT NULL,
  categoria_id INTEGER NULL,
  frecuencia TEXT NOT NULL CHECK (frecuencia IN ('diaria', 'semanal', 'mensual', 'anual')),
  proxima_fecha TEXT NOT NULL,
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
  FOREIGN KEY (cuenta_id) REFERENCES cuentas(id) ON DELETE RESTRICT,
  FOREIGN KEY (categoria_id) REFERENCES categorias(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS movimientos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL CHECK (tipo IN ('gasto', 'ingreso', 'transferencia')),
  importe REAL NOT NULL CHECK (importe > 0),
  fecha TEXT NOT NULL,
  hora TEXT NULL,
  estado TEXT NOT NULL DEFAULT 'pagado' CHECK (estado IN ('pagado', 'pendiente')),
  cuenta_id INTEGER NOT NULL,
  cuenta_destino_id INTEGER NULL,
  categoria_id INTEGER NULL,
  lugar_id INTEGER NULL,
  nota TEXT NULL,
  recurrente_id INTEGER NULL,
  FOREIGN KEY (cuenta_id) REFERENCES cuentas(id) ON DELETE RESTRICT,
  FOREIGN KEY (cuenta_destino_id) REFERENCES cuentas(id) ON DELETE RESTRICT,
  FOREIGN KEY (categoria_id) REFERENCES categorias(id) ON DELETE SET NULL,
  FOREIGN KEY (lugar_id) REFERENCES lugares(id) ON DELETE SET NULL,
  FOREIGN KEY (recurrente_id) REFERENCES recurrentes(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS etiquetas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS movimiento_etiquetas (
  movimiento_id INTEGER NOT NULL,
  etiqueta_id INTEGER NOT NULL,
  PRIMARY KEY (movimiento_id, etiqueta_id),
  FOREIGN KEY (movimiento_id) REFERENCES movimientos(id) ON DELETE CASCADE,
  FOREIGN KEY (etiqueta_id) REFERENCES etiquetas(id) ON DELETE CASCADE
);

-- Índices para acelerar filtros en la app y en Metabase
CREATE INDEX IF NOT EXISTS idx_movimientos_fecha ON movimientos(fecha);
CREATE INDEX IF NOT EXISTS idx_movimientos_cuenta ON movimientos(cuenta_id);
CREATE INDEX IF NOT EXISTS idx_movimientos_categoria ON movimientos(categoria_id);
CREATE INDEX IF NOT EXISTS idx_movimientos_lugar ON movimientos(lugar_id);
CREATE INDEX IF NOT EXISTS idx_movimientos_estado ON movimientos(estado);

-- Vista desnormalizada lista para Metabase y exportación CSV
DROP VIEW IF EXISTS v_movimientos_metabase;
CREATE VIEW v_movimientos_metabase AS
SELECT
  m.id,
  m.fecha,
  substr(m.fecha, 1, 7) AS anio_mes,
  m.hora,
  m.tipo,
  m.estado,
  m.importe,
  CASE
    WHEN m.tipo = 'gasto' THEN -m.importe
    WHEN m.tipo = 'ingreso' THEN m.importe
    ELSE 0
  END AS impacto_neto,
  c_origen.nombre AS cuenta,
  c_origen.tipo AS tipo_cuenta,
  c_destino.nombre AS cuenta_destino,
  cat_padre.nombre AS categoria_principal,
  cat.nombre AS categoria,
  l.nombre AS lugar,
  l.es_favorito AS lugar_favorito,
  m.nota,
  GROUP_CONCAT(e.nombre, ', ') AS etiquetas
FROM movimientos m
INNER JOIN cuentas c_origen ON m.cuenta_id = c_origen.id
LEFT JOIN cuentas c_destino ON m.cuenta_destino_id = c_destino.id
LEFT JOIN categorias cat ON m.categoria_id = cat.id
LEFT JOIN categorias cat_padre ON cat.padre_id = cat_padre.id
LEFT JOIN lugares l ON m.lugar_id = l.id
LEFT JOIN movimiento_etiquetas me ON m.id = me.movimiento_id
LEFT JOIN etiquetas e ON me.etiqueta_id = e.id
GROUP BY m.id;
`;
Confirmación para avanzar
Revisa si quieres ajustar algún campo, restricción o columna en la vista v_movimientos_metabase. Si todo encaja, confírmame y pasamos al siguiente bloque: inicialización de la conexión SQLite (src/db/database.ts), datos semilla iniciales (cuentas/categorías base) y repositorios CRUD.

Sigue

Continuamos con el Bloque 2: gestión de la conexión SQLite singleton (src/db/database.ts), carga de datos iniciales por defecto (cuentas y categorías base en la primera apertura) y los servicios CRUD desacoplados en src/services/.

1. Conexión SQLite y Datos Semilla (src/db/database.ts)
Usa la API asíncrona moderna de expo-sqlite (openDatabaseAsync), ejecuta el esquema dentro de una transacción e inserta cuentas y categorías iniciales solo si la tabla cuentas está vacía.

TypeScript
import * as SQLite from 'expo-sqlite';
import { SCHEMA_SQL } from './schema';

export const DB_NAME = 'control_gastos.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }

  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync(SCHEMA_SQL);
  await seedInitialData(db);

  dbInstance = db;
  return db;
}

// Permite cerrar y limpiar la referencia antes de exportar o restaurar el archivo .db
export async function closeDatabase(): Promise<void> {
  if (dbInstance) {
    await dbInstance.closeAsync();
    dbInstance = null;
  }
}

async function seedInitialData(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ total: number }>(
    'SELECT COUNT(*) as total FROM cuentas'
  );

  if (row && row.total > 0) {
    return;
  }

  await db.withTransactionAsync(async () => {
    // 1. Cuentas por defecto
    await db.execAsync(`
INSERT INTO cuentas (nombre, tipo, saldo_inicial, activa) VALUES
        ('Cuenta Principal', 'banco', 0, 1),
        ('Efectivo', 'efectivo', 0, 1),
        ('Tarjeta Crédito', 'tarjeta', 0, 1);
    `);

    // 2. Categorías principales de Gasto
    await db.execAsync(`
      INSERT INTO categorias (nombre, padre_id, tipo, icono, color) VALUES
        ('Alimentación', NULL, 'gasto', 'cart', '#2E7D32'),
        ('Ocio y Hostelería', NULL, 'gasto', 'wine', '#C0392B'),
        ('Transporte', NULL, 'gasto', 'car', '#1565C0'),
        ('Hogar y Suministros', NULL, 'gasto', 'home', '#6A1B9A'),
        ('Salud y Deporte', NULL, 'gasto', 'fitness', '#00838F'),
        ('Suscripciones y Tech', NULL, 'gasto', 'laptop', '#37474F'),
        ('Otros Gastos', NULL, 'gasto', 'pricetag', '#757575');
    `);

    // 3. Subcategorías frecuentes (enlazadas por nombre a su padre)
    await db.execAsync(`
      INSERT INTO categorias (nombre, padre_id, tipo, icono, color)
      SELECT 'Supermercado', id, 'gasto', 'basket', '#2E7D32' FROM categorias WHERE nombre = 'Alimentación';

      INSERT INTO categorias (nombre, padre_id, tipo, icono, color)
      SELECT 'Bares y Vinotecas', id, 'gasto', 'wine', '#C0392B' FROM categorias WHERE nombre = 'Ocio y Hostelería';

      INSERT INTO categorias (nombre, padre_id, tipo, icono, color)
      SELECT 'Restaurantes', id, 'gasto', 'restaurant', '#C0392B' FROM categorias WHERE nombre = 'Ocio y Hostelería';

      INSERT INTO categorias (nombre, padre_id, tipo, icono, color)
      SELECT 'Gasolina', id, 'gasto', 'speedometer', '#1565C0' FROM categorias WHERE nombre = 'Transporte';
    `);

    // 4. Categorías de Ingreso
    await db.execAsync(`
      INSERT INTO categorias (nombre, padre_id, tipo, icono, color) VALUES
        ('Nómina', NULL, 'ingreso', 'cash', '#50C878'),
        ('Otros Ingresos', NULL, 'ingreso', 'add-circle', '#26A69A');
    `);
  });
}
2. Servicio de Catálogos: Cuentas, Categorías y Lugares (src/services/catalogosService.ts)
Gestiona los maestros necesarios para los formularios y los filtros por lugar de confianza o categoría.

TypeScript
import { getDatabase } from '../db/database';
import { Categoria, Cuenta, Etiqueta, Lugar, TipoCategoria, TipoCuenta } from '../models';

export const catalogosService = {
  // --- CUENTAS ---
  async getCuentas(soloActivas = true): Promise<Cuenta[]> {
    const db = await getDatabase();
    const query = soloActivas
      ? 'SELECT *FROM cuentas WHERE activa = 1 ORDER BY id ASC'
      : 'SELECT* FROM cuentas ORDER BY activa DESC, id ASC';
    return db.getAllAsync<Cuenta>(query);
  },

  async crearCuenta(nombre: string, tipo: TipoCuenta, saldoInicial = 0): Promise<number> {
    const db = await getDatabase();
    const res = await db.runAsync(
      'INSERT INTO cuentas (nombre, tipo, saldo_inicial, activa) VALUES (?, ?, ?, 1)',
      [nombre.trim(), tipo, saldoInicial]
    );
    return res.lastInsertRowId;
  },

  // --- CATEGORÍAS ---
  async getCategorias(tipo?: TipoCategoria): Promise<Categoria[]> {
    const db = await getDatabase();
    if (tipo) {
      return db.getAllAsync<Categoria>(
        'SELECT *FROM categorias WHERE tipo = ? ORDER BY COALESCE(padre_id, id), padre_id IS NOT NULL, nombre ASC',
        [tipo]
      );
    }
    return db.getAllAsync<Categoria>(
      'SELECT* FROM categorias ORDER BY tipo, COALESCE(padre_id, id), padre_id IS NOT NULL, nombre ASC'
    );
  },

  async crearCategoria(
    nombre: string,
    tipo: TipoCategoria,
    padreId: number | null = null,
    icono: string | null = null,
    color: string | null = null
  ): Promise<number> {
    const db = await getDatabase();
    const res = await db.runAsync(
      'INSERT INTO categorias (nombre, padre_id, tipo, icono, color) VALUES (?, ?, ?, ?, ?)',
      [nombre.trim(), padreId, tipo, icono, color]
    );
    return res.lastInsertRowId;
  },

  // --- LUGARES (Sitios concretos / de confianza) ---
  async getLugares(soloFavoritos = false): Promise<Lugar[]> {
    const db = await getDatabase();
    const query = soloFavoritos
      ? 'SELECT *FROM lugares WHERE es_favorito = 1 ORDER BY nombre ASC'
      : 'SELECT* FROM lugares ORDER BY es_favorito DESC, nombre ASC';
    return db.getAllAsync<Lugar>(query);
  },

  async crearLugar(
    nombre: string,
    categoriaId: number | null = null,
    esFavorito = false,
    notas: string | null = null
  ): Promise<number> {
    const db = await getDatabase();
    const res = await db.runAsync(
      'INSERT INTO lugares (nombre, categoria_id, es_favorito, notas) VALUES (?, ?, ?, ?)',
      [nombre.trim(), categoriaId, esFavorito ? 1 : 0, notas]
    );
    return res.lastInsertRowId;
  },

  async toggleLugarFavorito(id: number, esFavorito: boolean): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('UPDATE lugares SET es_favorito = ? WHERE id = ?', [
      esFavorito ? 1 : 0,
      id,
    ]);
  },

  // --- ETIQUETAS ---
  async getEtiquetas(): Promise<Etiqueta[]> {
    const db = await getDatabase();
    return db.getAllAsync<Etiqueta>('SELECT * FROM etiquetas ORDER BY nombre ASC');
  },

  async obtenerOCrearEtiqueta(nombre: string): Promise<number> {
    const db = await getDatabase();
    const limpio = nombre.trim().toLowerCase();
    await db.runAsync('INSERT OR IGNORE INTO etiquetas (nombre) VALUES (?)', [limpio]);
    const row = await db.getFirstAsync<Etiqueta>(
      'SELECT * FROM etiquetas WHERE nombre = ?',
      [limpio]
    );
    return row!.id;
  },
};
3. Servicio de Movimientos y Consultas Analíticas (src/services/movimientosService.ts)
Incluye alta transaccional de movimientos con etiquetas, filtrado dinámico por múltiples columnas (lugar_id, categoria_id, cuenta_id, tipo, estado, rango de fechas o búsqueda de texto) y cálculo exacto de saldos por cuenta (considerando gastos, ingresos y transferencias).

TypeScript
import { getDatabase } from '../db/database';
import {
  EstadoMovimiento,
  MovimientoDetalle,
  TipoMovimiento,
} from '../models';
import { catalogosService } from './catalogosService';

export interface NuevoMovimientoInput {
  tipo: TipoMovimiento;
  importe: number;
  fecha: string; // YYYY-MM-DD
  hora?: string | null;
  estado?: EstadoMovimiento;
  cuenta_id: number;
  cuenta_destino_id?: number | null;
  categoria_id?: number | null;
  lugar_id?: number | null;
  nota?: string | null;
  recurrente_id?: number | null;
  etiquetas?: string[]; // Nombres de etiquetas: ['vino', 'amigos']
}

export interface FiltrosMovimiento {
  tipo?: TipoMovimiento;
  estado?: EstadoMovimiento;
  cuenta_id?: number;
  categoria_id?: number;
  lugar_id?: number;
  fecha_desde?: string;
  fecha_hasta?: string;
  busqueda?: string;
}

export interface SaldoCuenta {
  id: number;
  nombre: string;
  tipo: string;
  saldo_actual: number;
}

export const movimientosService = {
  async crearMovimiento(input: NuevoMovimientoInput): Promise<number> {
    const db = await getDatabase();
    let movimientoId = 0;

    await db.withTransactionAsync(async () => {
      const res = await db.runAsync(
        `INSERT INTO movimientos (
          tipo, importe, fecha, hora, estado, cuenta_id, cuenta_destino_id,
          categoria_id, lugar_id, nota, recurrente_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.tipo,
          input.importe,
          input.fecha,
          input.hora ?? null,
          input.estado ?? 'pagado',
          input.cuenta_id,
          input.tipo === 'transferencia' ? input.cuenta_destino_id ?? null : null,
          input.tipo === 'transferencia' ? null : input.categoria_id ?? null,
          input.lugar_id ?? null,
          input.nota?.trim() || null,
          input.recurrente_id ?? null,
        ]
      );

      movimientoId = res.lastInsertRowId;

      if (input.etiquetas && input.etiquetas.length > 0) {
        for (const tag of input.etiquetas) {
          if (!tag.trim()) continue;
          const etiquetaId = await catalogosService.obtenerOCrearEtiqueta(tag);
          await db.runAsync(
            'INSERT OR IGNORE INTO movimiento_etiquetas (movimiento_id, etiqueta_id) VALUES (?, ?)',
            [movimientoId, etiquetaId]
          );
        }
      }
    });

    return movimientoId;
  },

  async getMovimientos(filtros: FiltrosMovimiento = {}, limite = 100): Promise<MovimientoDetalle[]> {
    const db = await getDatabase();
    const condiciones: string[] = [];
    const params: (string | number)[] = [];

    if (filtros.tipo) {
      condiciones.push('m.tipo = ?');
      params.push(filtros.tipo);
    }
    if (filtros.estado) {
      condiciones.push('m.estado = ?');
      params.push(filtros.estado);
    }
    if (filtros.cuenta_id) {
      condiciones.push('(m.cuenta_id = ? OR m.cuenta_destino_id = ?)');
      params.push(filtros.cuenta_id, filtros.cuenta_id);
    }
    if (filtros.categoria_id) {
      condiciones.push('(m.categoria_id = ? OR cat.padre_id = ?)');
      params.push(filtros.categoria_id, filtros.categoria_id);
    }
    if (filtros.lugar_id) {
      condiciones.push('m.lugar_id = ?');
      params.push(filtros.lugar_id);
    }
    if (filtros.fecha_desde) {
      condiciones.push('m.fecha >= ?');
      params.push(filtros.fecha_desde);
    }
    if (filtros.fecha_hasta) {
      condiciones.push('m.fecha <= ?');
      params.push(filtros.fecha_hasta);
    }
    if (filtros.busqueda && filtros.busqueda.trim()) {
      condiciones.push('(m.nota LIKE ? OR l.nombre LIKE ? OR cat.nombre LIKE ?)');
      const term = `%${filtros.busqueda.trim()}%`;
      params.push(term, term, term);
    }

    const whereClause = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
    params.push(limite);

    const sql = `
      SELECT
        m.*,
        c_origen.nombre AS cuenta_nombre,
        c_destino.nombre AS cuenta_destino_nombre,
        cat.nombre AS categoria_nombre,
        cat_padre.nombre AS categoria_padre_nombre,
        l.nombre AS lugar_nombre,
        l.es_favorito AS lugar_favorito,
        GROUP_CONCAT(e.nombre, ', ') AS etiquetas
      FROM movimientos m
      INNER JOIN cuentas c_origen ON m.cuenta_id = c_origen.id
      LEFT JOIN cuentas c_destino ON m.cuenta_destino_id = c_destino.id
      LEFT JOIN categorias cat ON m.categoria_id = cat.id
      LEFT JOIN categorias cat_padre ON cat.padre_id = cat_padre.id
      LEFT JOIN lugares l ON m.lugar_id = l.id
      LEFT JOIN movimiento_etiquetas me ON m.id = me.movimiento_id
      LEFT JOIN etiquetas e ON me.etiqueta_id = e.id
      ${whereClause}
      GROUP BY m.id
      ORDER BY m.fecha DESC, COALESCE(m.hora, '00:00') DESC, m.id DESC
      LIMIT ?
    `;

    return db.getAllAsync<MovimientoDetalle>(sql, params);
  },

  async getSaldosCuentas(): Promise<SaldoCuenta[]> {
    const db = await getDatabase();
    return db.getAllAsync<SaldoCuenta>(`
SELECT
        c.id,
        c.nombre,
        c.tipo,
        c.saldo_inicial
        + COALESCE((SELECT SUM(importe) FROM movimientos WHERE cuenta_id = c.id AND tipo = 'ingreso' AND estado = 'pagado'), 0)
        - COALESCE((SELECT SUM(importe) FROM movimientos WHERE cuenta_id = c.id AND tipo = 'gasto' AND estado = 'pagado'), 0)
        - COALESCE((SELECT SUM(importe) FROM movimientos WHERE cuenta_id = c.id AND tipo = 'transferencia' AND estado = 'pagado'), 0)
        + COALESCE((SELECT SUM(importe) FROM movimientos WHERE cuenta_destino_id = c.id AND tipo = 'transferencia' AND estado = 'pagado'), 0)
        AS saldo_actual
      FROM cuentas c
      WHERE c.activa = 1
      ORDER BY c.id ASC
    `);
  },

  async marcarComoPagado(id: number): Promise<void> {
    const db = await getDatabase();
    await db.runAsync("UPDATE movimientos SET estado = 'pagado' WHERE id = ?", [id]);
  },

  async eliminarMovimiento(id: number): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM movimientos WHERE id = ?', [id]);
  },
};
Confirmación para avanzar
Confírmame si quieres revisar o ajustar algo de esta capa de datos y servicios, o si seguimos al Bloque 3: el servicio de exportación hacia PC (src/services/exportService.ts para .db y .csv listo para Metabase) y el gestor de movimientos recurrentes (src/services/recurrentesService.ts).

Si

Seguimos con el Bloque 3: el servicio de exportación hacia PC (src/services/exportService.ts) preparado para Metabase (con PRAGMA wal_checkpoint(TRUNCATE) antes de copiar el .db y generación de .csv con BOM UTF-8 para Excel/Metabase) y el gestor automático de movimientos recurrentes (src/services/recurrentesService.ts).

1. Servicio de Exportación .db y .csv (src/services/exportService.ts)
Cuando SQLite opera en modo WAL (Write-Ahead Logging), los cambios recientes viven temporalmente en el archivo -wal hasta que se vuelcan al .db principal. Ejecutar PRAGMA wal_checkpoint(TRUNCATE); y cerrar la conexión antes de copiar garantiza que Metabase lea el archivo íntegro y sin bloqueos.

TypeScript
import *as FileSystem from 'expo-file-system';
import* as Sharing from 'expo-sharing';
import { closeDatabase, DB_NAME, getDatabase } from '../db/database';

function getTimestamp(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${yyyy}${mm}${dd}_${hh}${min}`;
}

function escaparCeldaCSV(valor: unknown): string {
  if (valor === null || valor === undefined) return '';
  const texto = String(valor);
  if (texto.includes('"') || texto.includes(',') || texto.includes('\n') || texto.includes(';')) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

export const exportService = {
  /**

- Consolida el WAL, cierra SQLite, copia el archivo .db a caché con marca temporal
- y abre el diálogo nativo para enviarlo al PC (AirDrop, Drive, Telegram, Email, etc.).
   */
  async exportarBaseDeDatos(): Promise<void> {
    const db = await getDatabase();
    await db.execAsync('PRAGMA wal_checkpoint(TRUNCATE);');
    await closeDatabase();

    const origenUri = `${FileSystem.documentDirectory}SQLite/${DB_NAME}`;
    const info = await FileSystem.getInfoAsync(origenUri);

    if (!info.exists) {
      throw new Error('No se encontró el archivo de base de datos en el dispositivo.');
    }

    const destinoUri = `${FileSystem.cacheDirectory}control_gastos_${getTimestamp()}.db`;
    await FileSystem.copyAsync({ from: origenUri, to: destinoUri });

    // Reabrimos la conexión inmediatamente para que la app siga operativa
    await getDatabase();

    if (!(await Sharing.isAvailableAsync())) {
      throw new Error('La función de compartir no está disponible en este dispositivo.');
    }

    await Sharing.shareAsync(destinoUri, {
      mimeType: 'application/x-sqlite3',
      dialogTitle: 'Exportar base de datos SQLite para Metabase',
      UTI: 'public.database',
    });
  },

  /**

- Exporta la vista v_movimientos_metabase completa a un archivo CSV con BOM UTF-8
- para conservar tildes y eñes al abrirlo en Excel o importarlo en herramientas externas.
   */
  async exportarCSV(): Promise<void> {
    const db = await getDatabase();
    const filas = await db.getAllAsync<Record<string, unknown>>(
      'SELECT* FROM v_movimientos_metabase ORDER BY fecha DESC, id DESC'
    );

    const cabeceras = [
      'id',
      'fecha',
      'anio_mes',
      'hora',
      'tipo',
      'estado',
      'importe',
      'impacto_neto',
      'cuenta',
      'tipo_cuenta',
      'cuenta_destino',
      'categoria_principal',
      'categoria',
      'lugar',
      'lugar_favorito',
      'nota',
      'etiquetas',
    ];

    const lineas: string[] = [cabeceras.join(',')];

    for (const fila of filas) {
      const valores = cabeceras.map((col) => escaparCeldaCSV(fila[col]));
      lineas.push(valores.join(','));
    }

    // \uFEFF = BOM UTF-8 para compatibilidad total con caracteres en español
    const contenidoCSV = '\uFEFF' + lineas.join('\n');
    const destinoUri = `${FileSystem.cacheDirectory}movimientos_${getTimestamp()}.csv`;

    await FileSystem.writeAsStringAsync(destinoUri, contenidoCSV, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    if (!(await Sharing.isAvailableAsync())) {
      throw new Error('La función de compartir no está disponible en este dispositivo.');
    }

    await Sharing.shareAsync(destinoUri, {
      mimeType: 'text/csv',
      dialogTitle: 'Exportar movimientos en CSV',
      UTI: 'public.comma-separated-values-text',
    });
  },
};
2. Servicio de Movimientos Recurrentes (src/services/recurrentesService.ts)
Gestiona suscripciones, nóminas o gastos fijos y evalúa automáticamente al abrir la app si hay alguna regla vencida (proxima_fecha <= hoy), generando el movimiento correspondiente y avanzando la próxima fecha de ejecución.

TypeScript
import { getDatabase } from '../db/database';
import { FrecuenciaRecurrente, Recurrente, TipoMovimiento } from '../models';

export interface NuevaRecurrenteInput {
  tipo: TipoMovimiento;
  importe: number;
  cuenta_id: number;
  categoria_id?: number | null;
  frecuencia: FrecuenciaRecurrente;
  proxima_fecha: string; // YYYY-MM-DD
}

function calcularSiguienteFecha(fechaISO: string, frecuencia: FrecuenciaRecurrente): string {
  const [anio, mes, dia] = fechaISO.split('-').map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));

  switch (frecuencia) {
    case 'diaria':
      fecha.setUTCDate(fecha.getUTCDate() + 1);
      break;
    case 'semanal':
      fecha.setUTCDate(fecha.getUTCDate() + 7);
      break;
    case 'mensual':
      fecha.setUTCMonth(fecha.getUTCMonth() + 1);
      break;
    case 'anual':
      fecha.setUTCFullYear(fecha.getUTCFullYear() + 1);
      break;
  }

  return fecha.toISOString().slice(0, 10);
}

function obtenerFechaHoyISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const recurrentesService = {
  async getRecurrentes(soloActivas = true): Promise<Recurrente[]> {
    const db = await getDatabase();
    const sql = soloActivas
      ? 'SELECT *FROM recurrentes WHERE activa = 1 ORDER BY proxima_fecha ASC'
      : 'SELECT* FROM recurrentes ORDER BY activa DESC, proxima_fecha ASC';
    return db.getAllAsync<Recurrente>(sql);
  },

  async crearRecurrente(input: NuevaRecurrenteInput): Promise<number> {
    const db = await getDatabase();
    const res = await db.runAsync(
      `INSERT INTO recurrentes (tipo, importe, cuenta_id, categoria_id, frecuencia, proxima_fecha, activa)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [
        input.tipo,
        input.importe,
        input.cuenta_id,
        input.categoria_id ?? null,
        input.frecuencia,
        input.proxima_fecha,
      ]
    );
    return res.lastInsertRowId;
  },

  async toggleActiva(id: number, activa: boolean): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('UPDATE recurrentes SET activa = ? WHERE id = ?', [activa ? 1 : 0, id]);
  },

  /**

- Comprueba reglas recurrentes vencidas hasta hoy y genera los movimientos pendientes.
- Devuelve el número de movimientos generados.
   */
  async procesarPendientes(): Promise<number> {
    const db = await getDatabase();
    const hoy = obtenerFechaHoyISO();
    const activas = await db.getAllAsync<Recurrente>(
      'SELECT* FROM recurrentes WHERE activa = 1 AND proxima_fecha <= ?',
      [hoy]
    );

    if (activas.length === 0) return 0;

    let generados = 0;

    await db.withTransactionAsync(async () => {
      for (const regla of activas) {
        let fechaIteracion = regla.proxima_fecha;

        // Si han pasado varios periodos sin abrir la app, genera cada ocurrencia vencida
        while (fechaIteracion <= hoy) {
          await db.runAsync(
            `INSERT INTO movimientos (
              tipo, importe, fecha, estado, cuenta_id, categoria_id, nota, recurrente_id
            ) VALUES (?, ?, ?, 'pagado', ?, ?, ?, ?)`,
            [
              regla.tipo,
              regla.importe,
              fechaIteracion,
              regla.cuenta_id,
              regla.categoria_id,
              `Recurrente (${regla.frecuencia})`,
              regla.id,
            ]
          );

          generados++;
          fechaIteracion = calcularSiguienteFecha(fechaIteracion, regla.frecuencia);
        }

        await db.runAsync('UPDATE recurrentes SET proxima_fecha = ? WHERE id = ?', [
          fechaIteracion,
          regla.id,
        ]);
      }
    });

    return generados;
  },
};
Confirmación para avanzar
Con esto queda completa toda la capa de datos, lógica de negocio y exportación a Metabase. Confírmame si quieres revisar algún detalle o pasamos al Bloque 4 (Interfaz y Navegación con Expo Router): layout de pestañas (app/(tabs)/_layout.tsx), pantalla Inicio (app/(tabs)/index.tsx con resumen de saldos y acceso rápido a + Nuevo) y el formulario Nuevo Movimiento (app/nuevo.tsx con selector rápido de lugares favoritos y creación al vuelo de sitios de confianza).

Si

Arrancamos con el Bloque 4: la navegación principal con Expo Router, la pantalla de Inicio (saldos por cuenta, total global, últimos movimientos y botón de acceso rápido) y la pantalla modal Nuevo Movimiento (con selector de lugares frecuentes y creación rápida de un sitio nuevo al vuelo sin salir del formulario).

1. Layout Raíz y Pestañas (app/_layout.tsx y app/(tabs)/_layout.tsx)
En app/_layout.tsx registramos el stack principal para que app/nuevo.tsx se abra como modal y ejecutamos la revisión automática de movimientos recurrentes al iniciar la app:

TypeScript
// app/_layout.tsx
import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { getDatabase } from '../src/db/database';
import { recurrentesService } from '../src/services/recurrentesService';

export default function RootLayout() {
  useEffect(() => {
    (async () => {
      await getDatabase();
      await recurrentesService.procesarPendientes();
    })();
  }, []);

  return (
    <Stack>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="nuevo"
        options={{
          presentation: 'modal',
          title: 'Nuevo Movimiento',
          headerStyle: { backgroundColor: '#121212' },
          headerTintColor: '#FFFFFF',
        }}
      />
    </Stack>
  );
}
En app/(tabs)/_layout.tsx configuramos las tres pestañas acordadas (Inicio, Historial, Ajustes):

TypeScript
// app/(tabs)/_layout.tsx
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#50C878',
        tabBarInactiveTintColor: '#8E8E93',
        tabBarStyle: {
          backgroundColor: '#121212',
          borderTopColor: '#262626',
        },
        headerStyle: { backgroundColor: '#121212' },
        headerTintColor: '#FFFFFF',
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Inicio',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="wallet-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="historial"
        options={{
          title: 'Historial',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="list-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="ajustes"
        options={{
          title: 'Ajustes',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="settings-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
2. Pantalla de Inicio (app/(tabs)/index.tsx)
Muestra el patrimonio total, el desglose por cuenta, los últimos 5 movimientos (indicando lugar, categoría y estado pendiente si aplica) y un botón flotante + para registrar un movimiento en segundos.

TypeScript
// app/(tabs)/index.tsx
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MovimientoDetalle } from '../../src/models';
import {
  movimientosService,
  SaldoCuenta,
} from '../../src/services/movimientosService';

export default function InicioScreen() {
  const router = useRouter();
  const [saldos, setSaldos] = useState<SaldoCuenta[]>([]);
  const [recientes, setRecientes] = useState<MovimientoDetalle[]>([]);
  const [cargando, setCargando] = useState(false);

  const cargarDatos = useCallback(async () => {
    setCargando(true);
    try {
      const [listaSaldos, listaMovs] = await Promise.all([
        movimientosService.getSaldosCuentas(),
        movimientosService.getMovimientos({}, 6),
      ]);
      setSaldos(listaSaldos);
      setRecientes(listaMovs);
    } finally {
      setCargando(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargarDatos();
    }, [cargarDatos])
  );

  const balanceTotal = saldos.reduce((acc, c) => acc + c.saldo_actual, 0);

  const formatearEuros = (valor: number) =>
    `${valor.toLocaleString('es-ES', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} €`;

  return (
    <View style={styles.container}>
      <FlatList
        data={recientes}
        keyExtractor={(item) => String(item.id)}
        refreshControl={
          <RefreshControl refreshing={cargando} onRefresh={cargarDatos} tintColor="#50C878" />
        }
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <>
            {/*Tarjeta de Balance Global*/}
            <View style={styles.heroCard}>
              <Text style={styles.heroLabel}>Balance Total</Text>
              <Text style={styles.heroAmount}>{formatearEuros(balanceTotal)}</Text>
            </View>

            {/* Desglose por Cuentas */}
            <Text style={styles.sectionTitle}>Cuentas activas</Text>
            <View style={styles.cuentasGrid}>
              {saldos.map((cuenta) => (
                <View key={cuenta.id} style={styles.cuentaCard}>
                  <Text style={styles.cuentaNombre} numberOfLines={1}>
                    {cuenta.nombre}
                  </Text>
                  <Text
                    style={[
                      styles.cuentaSaldo,
                      cuenta.saldo_actual < 0 && styles.textoNegativo,
                    ]}
                  >
                    {formatearEuros(cuenta.saldo_actual)}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionTitle}>Últimos movimientos</Text>
              <Pressable onPress={() => router.push('/(tabs)/historial')}>
                <Text style={styles.linkText}>Ver todos</Text>
              </Pressable>
            </View>
          </>
        }
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            Aún no hay movimientos registrados. Pulsa + para añadir el primero.
          </Text>
        }
        renderItem={({ item }) => {
          const esGasto = item.tipo === 'gasto';
          const esIngreso = item.tipo === 'ingreso';
          const signo = esGasto ? '-' : esIngreso ? '+' : '⇄';

          return (
            <View style={styles.movRow}>
              <View style={styles.movInfo}>
                <Text style={styles.movTitulo} numberOfLines={1}>
                  {item.lugar_nombre
                    ? `${item.lugar_nombre} · ${item.categoria_nombre ?? 'Sin categoría'}`
                    : item.categoria_nombre ?? 'Transferencia'}
                </Text>
                <Text style={styles.movSubtitulo} numberOfLines={1}>
                  {item.fecha} · {item.cuenta_nombre}
                  {item.estado === 'pendiente' ? ' · PENDIENTE' : ''}
                  {item.nota ? ` · ${item.nota}` : ''}
                </Text>
              </View>
              <Text
                style={[
                  styles.movImporte,
                  esGasto && styles.textoNegativo,
                  esIngreso && styles.textoPositivo,
                ]}
              >
                {signo} {formatearEuros(item.importe)}
              </Text>
            </View>
          );
        }}
      />

      {/* Botón flotante Nuevo Movimiento */}
      <Pressable
        style={styles.fab}
        onPress={() => router.push('/nuevo')}
        accessibilityLabel="Añadir nuevo movimiento"
      >
        <Ionicons name="add" size={30} color="#121212" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0D0D0D' },
  listContent: { padding: 16, paddingBottom: 96 },
  heroCard: {
    backgroundColor: '#1A1A1A',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#2A2A2A',
    marginBottom: 20,
  },
  heroLabel: { color: '#A0A0A0', fontSize: 13, textTransform: 'uppercase', letterSpacing: 1 },
  heroAmount: { color: '#FFFFFF', fontSize: 34, fontWeight: '700', marginTop: 6 },
  sectionTitle: { color: '#E0E0E0', fontSize: 16, fontWeight: '600', marginBottom: 10 },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 10,
  },
  linkText: { color: '#50C878', fontSize: 14, fontWeight: '500' },
  cuentasGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cuentaCard: {
    backgroundColor: '#161616',
    borderRadius: 12,
    padding: 12,
    minWidth: '48%',
    flexGrow: 1,
    borderWidth: 1,
    borderColor: '#242424',
  },
  cuentaNombre: { color: '#9E9E9E', fontSize: 13 },
  cuentaSaldo: { color: '#FFFFFF', fontSize: 17, fontWeight: '600', marginTop: 4 },
  movRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#161616',
    padding: 14,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#222222',
  },
  movInfo: { flex: 1, paddingRight: 12 },
  movTitulo: { color: '#FFFFFF', fontSize: 15, fontWeight: '500' },
  movSubtitulo: { color: '#8E8E93', fontSize: 12, marginTop: 3 },
  movImporte: { color: '#E0E0E0', fontSize: 15, fontWeight: '700' },
  textoNegativo: { color: '#C0392B' },
  textoPositivo: { color: '#50C878' },
  emptyText: { color: '#757575', textAlign: 'center', marginTop: 24, fontSize: 14 },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#50C878',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
  },
});
3. Formulario Nuevo Movimiento con Lugares al Vuelo (app/nuevo.tsx)
Diseñado para registrar gastos en segundos:

Selector de tipo (gasto, ingreso, transferencia).

Teclado numérico decimal con soporte para coma o punto (12,50 o 12.50).

Selector rápido de Lugar / Sitio de confianza mediante chips horizontales más un botón + Nuevo sitio inline para guardar una vinoteca, supermercado o restaurante nuevo en ese instante.

Campo de etiquetas separadas por comas (vino, viernes).

TypeScript
// app/nuevo.tsx
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Categoria, Cuenta, EstadoMovimiento, Lugar, TipoMovimiento } from '../src/models';
import { catalogosService } from '../src/services/catalogosService';
import { movimientosService } from '../src/services/movimientosService';

function hoyISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function NuevoMovimientoScreen() {
  const router = useRouter();

  const [tipo, setTipo] = useState<TipoMovimiento>('gasto');
  const [importeTexto, setImporteTexto] = useState('');
  const [fecha, setFecha] = useState(hoyISO());
  const [estado, setEstado] = useState<EstadoMovimiento>('pagado');

  const [cuentas, setCuentas] = useState<Cuenta[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [lugares, setLugares] = useState<Lugar[]>([]);

  const [cuentaId, setCuentaId] = useState<number | null>(null);
  const [cuentaDestinoId, setCuentaDestinoId] = useState<number | null>(null);
  const [categoriaId, setCategoriaId] = useState<number | null>(null);
  const [lugarId, setLugarId] = useState<number | null>(null);
  const [nota, setNota] = useState('');
  const [etiquetasTexto, setEtiquetasTexto] = useState('');

  // Estado para crear un lugar nuevo sin salir del formulario
  const [mostrandoNuevoLugar, setMostrandoNuevoLugar] = useState(false);
  const [nuevoLugarNombre, setNuevoLugarNombre] = useState('');
  const [nuevoLugarFavorito, setNuevoLugarFavorito] = useState(true);

  useEffect(() => {
    (async () => {
      const [listaCuentas, listaCats, listaLugares] = await Promise.all([
        catalogosService.getCuentas(true),
        catalogosService.getCategorias(),
        catalogosService.getLugares(false),
      ]);
      setCuentas(listaCuentas);
      setCategorias(listaCats);
      setLugares(listaLugares);

      if (listaCuentas.length > 0) {
        setCuentaId(listaCuentas[0].id);
        if (listaCuentas.length > 1) {
          setCuentaDestinoId(listaCuentas[1].id);
        }
      }
    })();
  }, []);

  const categoriasFiltradas = categorias.filter((c) => c.tipo === tipo);

  const handleSeleccionarLugar = (lugar: Lugar) => {
    if (lugarId === lugar.id) {
      setLugarId(null);
      return;
    }
    setLugarId(lugar.id);
    // Autocompleta la categoría si el sitio tiene una asociada por defecto
    if (lugar.categoria_id && tipo !== 'transferencia') {
      setCategoriaId(lugar.categoria_id);
    }
  };

  const handleCrearLugarRapido = async () => {
    const nombreLimpio = nuevoLugarNombre.trim();
    if (!nombreLimpio) return;

    try {
      const id = await catalogosService.crearLugar(
        nombreLimpio,
        categoriaId,
        nuevoLugarFavorito,
        null
      );
      const actualizados = await catalogosService.getLugares(false);
      setLugares(actualizados);
      setLugarId(id);
      setNuevoLugarNombre('');
      setMostrandoNuevoLugar(false);
    } catch {
      Alert.alert('Aviso', 'Ese sitio ya existe en tu lista.');
    }
  };

  const handleGuardar = async () => {
    const importeNumerico = parseFloat(importeTexto.replace(',', '.'));
    if (isNaN(importeNumerico) || importeNumerico <= 0) {
      Alert.alert('Importe inválido', 'Introduce una cantidad mayor que 0.');
      return;
    }
    if (!cuentaId) {
      Alert.alert('Cuenta requerida', 'Selecciona una cuenta.');
      return;
    }
    if (tipo === 'transferencia' && (!cuentaDestinoId || cuentaId === cuentaDestinoId)) {
      Alert.alert('Transferencia inválida', 'Elige cuentas de origen y destino distintas.');
      return;
    }

    const etiquetas = etiquetasTexto
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    await movimientosService.crearMovimiento({
      tipo,
      importe: importeNumerico,
      fecha,
      estado,
      cuenta_id: cuentaId,
      cuenta_destino_id: tipo === 'transferencia' ? cuentaDestinoId : null,
      categoria_id: tipo === 'transferencia' ? null : categoriaId,
      lugar_id: lugarId,
      nota,
      etiquetas,
    });

    router.back();
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/*Selector de Tipo*/}
      <View style={styles.segmentRow}>
        {(['gasto', 'ingreso', 'transferencia'] as TipoMovimiento[]).map((t) => (
          <Pressable
            key={t}
            style={[styles.segmentBtn, tipo === t && styles.segmentBtnActive]}
            onPress={() => {
              setTipo(t);
              setCategoriaId(null);
            }}
          >
            <Text style={[styles.segmentText, tipo === t && styles.segmentTextActive]}>
              {t.toUpperCase()}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Importe */}
      <Text style={styles.label}>Importe (€)</Text>
      <TextInput
        style={styles.amountInput}
        placeholder="0,00"
        placeholderTextColor="#555"
        keyboardType="decimal-pad"
        value={importeTexto}
        onChangeText={setImporteTexto}
        autoFocus
      />

      {/* Cuenta Origen */}
      <Text style={styles.label}>{tipo === 'transferencia' ? 'Cuenta origen' : 'Cuenta'}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
        {cuentas.map((c) => (
          <Pressable
            key={c.id}
            style={[styles.chip, cuentaId === c.id && styles.chipSelected]}
            onPress={() => setCuentaId(c.id)}
          >
            <Text style={[styles.chipText, cuentaId === c.id && styles.chipTextSelected]}>
              {c.nombre}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Cuenta Destino (solo transferencias) */}
      {tipo === 'transferencia' && (
        <>
          <Text style={styles.label}>Cuenta destino</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
            {cuentas.map((c) => (
              <Pressable
                key={c.id}
                style={[styles.chip, cuentaDestinoId === c.id && styles.chipSelected]}
                onPress={() => setCuentaDestinoId(c.id)}
              >
                <Text
                  style={[styles.chipText, cuentaDestinoId === c.id && styles.chipTextSelected]}
                >
                  {c.nombre}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      )}

      {/* Categoría (gasto o ingreso) */}
      {tipo !== 'transferencia' && (
        <>
          <Text style={styles.label}>Categoría</Text>
          <View style={styles.wrapChips}>
            {categoriasFiltradas.map((cat) => (
              <Pressable
                key={cat.id}
                style={[styles.chip, categoriaId === cat.id && styles.chipSelected]}
                onPress={() => setCategoriaId(cat.id)}
              >
                <Text
                  style={[styles.chipText, categoriaId === cat.id && styles.chipTextSelected]}
                >
                  {cat.padre_id ? `↳ ${cat.nombre}` : cat.nombre}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}

      {/* Lugar / Sitio de confianza */}
      <View style={styles.rowBetween}>
        <Text style={styles.label}>Lugar / Sitio (opcional)</Text>
        <Pressable onPress={() => setMostrandoNuevoLugar((v) => !v)}>
          <Text style={styles.addInlineText}>
            {mostrandoNuevoLugar ? 'Cancelar' : '+ Nuevo sitio'}
          </Text>
        </Pressable>
      </View>

      {mostrandoNuevoLugar && (
        <View style={styles.inlineCard}>
          <TextInput
            style={styles.input}
            placeholder="Ej: Vinoteca El Rincón, Mercadona..."
            placeholderTextColor="#666"
            value={nuevoLugarNombre}
            onChangeText={setNuevoLugarNombre}
          />
          <View style={styles.rowBetween}>
            <Pressable onPress={() => setNuevoLugarFavorito((f) => !f)}>
              <Text style={styles.favToggleText}>
                {nuevoLugarFavorito ? '★ Sitio de confianza' : '☆ Sitio normal'}
              </Text>
            </Pressable>
            <Pressable style={styles.miniSaveBtn} onPress={handleCrearLugarRapido}>
              <Text style={styles.miniSaveText}>Guardar sitio</Text>
            </Pressable>
          </View>
        </View>
      )}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
        {lugares.map((l) => (
          <Pressable
            key={l.id}
            style={[styles.chip, lugarId === l.id && styles.chipSelected]}
            onPress={() => handleSeleccionarLugar(l)}
          >
            <Text style={[styles.chipText, lugarId === l.id && styles.chipTextSelected]}>
              {l.es_favorito ? `★ ${l.nombre}` : l.nombre}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Fecha y Estado */}
      <View style={styles.twoCols}>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Fecha (YYYY-MM-DD)</Text>
          <TextInput
            style={styles.input}
            value={fecha}
            onChangeText={setFecha}
            placeholder="2026-12-15"
            placeholderTextColor="#666"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.label}>Estado</Text>
          <View style={styles.segmentRow}>
            {(['pagado', 'pendiente'] as EstadoMovimiento[]).map((est) => (
              <Pressable
                key={est}
                style={[styles.segmentBtn, estado === est && styles.segmentBtnActive]}
                onPress={() => setEstado(est)}
              >
                <Text style={[styles.segmentText, estado === est && styles.segmentTextActive]}>
                  {est}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>

      {/* Nota y Etiquetas */}
      <Text style={styles.label}>Nota (opcional)</Text>
      <TextInput
        style={styles.input}
        placeholder="Detalle rápido del gasto..."
        placeholderTextColor="#666"
        value={nota}
        onChangeText={setNota}
      />

      <Text style={styles.label}>Etiquetas (separadas por coma)</Text>
      <TextInput
        style={styles.input}
        placeholder="vino, tapeo, finde"
        placeholderTextColor="#666"
        value={etiquetasTexto}
        onChangeText={setEtiquetasTexto}
        autoCapitalize="none"
      />

      <Pressable style={styles.saveBtn} onPress={handleGuardar}>
        <Text style={styles.saveBtnText}>Guardar Movimiento</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0D0D0D' },
  content: { padding: 16, paddingBottom: 48 },
  segmentRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#1A1A1A',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  segmentBtnActive: { backgroundColor: '#50C878', borderColor: '#50C878' },
  segmentText: { color: '#A0A0A0', fontSize: 12, fontWeight: '700' },
  segmentTextActive: { color: '#121212' },
  label: { color: '#BDBDBD', fontSize: 13, fontWeight: '600', marginTop: 12, marginBottom: 6 },
  amountInput: {
    backgroundColor: '#161616',
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '700',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  input: {
    backgroundColor: '#161616',
    color: '#FFFFFF',
    fontSize: 15,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  chipScroll: { flexDirection: 'row', marginBottom: 4 },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#1A1A1A',
    borderWidth: 1,
    borderColor: '#2E2E2E',
    marginRight: 8,
    marginBottom: 6,
  },
  chipSelected: { backgroundColor: '#50C878', borderColor: '#50C878' },
  chipText: { color: '#D0D0D0', fontSize: 13 },
  chipTextSelected: { color: '#121212', fontWeight: '700' },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  addInlineText: { color: '#50C878', fontSize: 13, fontWeight: '600' },
  inlineCard: {
    backgroundColor: '#181818',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#333',
    marginBottom: 10,
    gap: 10,
  },
  favToggleText: { color: '#FFD54F', fontSize: 13, fontWeight: '600' },
  miniSaveBtn: {
    backgroundColor: '#50C878',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  miniSaveText: { color: '#121212', fontWeight: '700', fontSize: 13 },
  twoCols: { flexDirection: 'row', gap: 12, marginTop: 4 },
  saveBtn: {
    backgroundColor: '#50C878',
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 24,
  },
  saveBtnText: { color: '#121212', fontSize: 16, fontWeight: '700' },
});
Confirmación para avanzar
Confírmame si quieres ajustar algo de Inicio o Nuevo Movimiento, o pasamos al Bloque 5 (cierre de la app): las pantallas de Historial (app/(tabs)/historial.tsx con filtros dinámicos por lugar, categoría, cuenta y contador instantáneo de visitas/gasto acumulado en el sitio filtrado) y Ajustes (app/(tabs)/ajustes.tsx con los botones de exportación .db y .csv hacia PC + alta rápida de cuentas/categorías/recurrentes).

Si

Completamos la aplicación en este Bloque 5 con las pantallas de Historial (app/(tabs)/historial.tsx) y Ajustes (app/(tabs)/ajustes.tsx), dejando todo funcional y listo para analizar en Metabase.

1. Pantalla de Historial con Filtros por Lugar, Categoría y Cuenta (app/(tabs)/historial.tsx)
Incluye una barra de métricas dinámicas en la cabecera que muestra en tiempo real el número de registros y el importe acumulado del filtro activo (ideal para responder al instante preguntas como "cuántas veces he ido a esta vinoteca y cuánto llevo gastado allí"), además de permitir liquidar pagos pendientes o eliminar movimientos.

TypeScript
// app/(tabs)/historial.tsx
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Categoria, Cuenta, Lugar, MovimientoDetalle } from '../../src/models';
import { catalogosService } from '../../src/services/catalogosService';
import { FiltrosMovimiento, movimientosService } from '../../src/services/movimientosService';

export default function HistorialScreen() {
  const [movimientos, setMovimientos] = useState<MovimientoDetalle[]>([]);
  const [lugares, setLugares] = useState<Lugar[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [cuentas, setCuentas] = useState<Cuenta[]>([]);

  const [busqueda, setBusqueda] = useState('');
  const [lugarSeleccionado, setLugarSeleccionado] = useState<number | undefined>(undefined);
  const [categoriaSeleccionada, setCategoriaSeleccionada] = useState<number | undefined>(undefined);
  const [cuentaSeleccionada, setCuentaSeleccionada] = useState<number | undefined>(undefined);
  const [soloPendientes, setSoloPendientes] = useState(false);

  const cargarCatalogos = useCallback(async () => {
    const [lugs, cats, ctas] = await Promise.all([
      catalogosService.getLugares(false),
      catalogosService.getCategorias(),
      catalogosService.getCuentas(false),
    ]);
    setLugares(lugs);
    setCategorias(cats);
    setCuentas(ctas);
  }, []);

  const cargarMovimientos = useCallback(async () => {
    const filtros: FiltrosMovimiento = {
      busqueda: busqueda.trim() || undefined,
      lugar_id: lugarSeleccionado,
      categoria_id: categoriaSeleccionada,
      cuenta_id: cuentaSeleccionada,
      estado: soloPendientes ? 'pendiente' : undefined,
    };
    const lista = await movimientosService.getMovimientos(filtros, 300);
    setMovimientos(lista);
  }, [busqueda, lugarSeleccionado, categoriaSeleccionada, cuentaSeleccionada, soloPendientes]);

  useFocusEffect(
    useCallback(() => {
      cargarCatalogos();
      cargarMovimientos();
    }, [cargarCatalogos, cargarMovimientos])
  );

  // Resumen instantáneo de los registros filtrados
  const resumenFiltro = useMemo(() => {
    let gastos = 0;
    let ingresos = 0;
    for (const m of movimientos) {
      if (m.tipo === 'gasto') gastos += m.importe;
      if (m.tipo === 'ingreso') ingresos += m.importe;
    }
    return {
      totalRegistros: movimientos.length,
      gastos,
      ingresos,
    };
  }, [movimientos]);

  const limpiarFiltros = () => {
    setBusqueda('');
    setLugarSeleccionado(undefined);
    setCategoriaSeleccionada(undefined);
    setCuentaSeleccionada(undefined);
    setSoloPendientes(false);
  };

  const handleOpcionesMovimiento = (item: MovimientoDetalle) => {
    const botones = [
      {
        text: 'Eliminar',
        style: 'destructive' as const,
        onPress: async () => {
          await movimientosService.eliminarMovimiento(item.id);
          cargarMovimientos();
        },
      },
      { text: 'Cancelar', style: 'cancel' as const },
    ];

    if (item.estado === 'pendiente') {
      botones.unshift({
        text: 'Marcar como pagado',
        style: 'default' as const,
        onPress: async () => {
          await movimientosService.marcarComoPagado(item.id);
          cargarMovimientos();
        },
      });
    }

    Alert.alert(
      item.lugar_nombre ?? item.categoria_nombre ?? 'Movimiento',
      `${item.fecha} · ${item.importe.toFixed(2)} €`,
      botones
    );
  };

  const hayFiltrosActivos =
    Boolean(busqueda) ||
    lugarSeleccionado !== undefined ||
    categoriaSeleccionada !== undefined ||
    cuentaSeleccionada !== undefined ||
    soloPendientes;

  return (
    <View style={styles.container}>
      {/*Buscador y Filtros*/}
      <View style={styles.filtersBox}>
        <View style={styles.searchRow}>
          <Ionicons name="search" size={18} color="#8E8E93" />
          <TextInput
            style={styles.searchInput}
            placeholder="Buscar nota, sitio o categoría..."
            placeholderTextColor="#666"
            value={busqueda}
            onChangeText={setBusqueda}
          />
          {hayFiltrosActivos && (
            <Pressable onPress={limpiarFiltros}>
              <Text style={styles.clearText}>Limpiar</Text>
            </Pressable>
          )}
        </View>

        {/* Filtro por Lugares / Sitios de confianza */}
        {lugares.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
            {lugares.map((l) => {
              const activo = lugarSeleccionado === l.id;
              return (
                <Pressable
                  key={`lug-${l.id}`}
                  style={[styles.chip, activo && styles.chipActive]}
                  onPress={() => setLugarSeleccionado(activo ? undefined : l.id)}
                >
                  <Text style={[styles.chipText, activo && styles.chipTextActive]}>
                    {l.es_favorito ? `★ ${l.nombre}` : l.nombre}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {/* Filtro por Categorías y Estado Pendiente */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
          <Pressable
            style={[styles.chip, soloPendientes && styles.chipWarnActive]}
            onPress={() => setSoloPendientes((p) => !p)}
          >
            <Text style={[styles.chipText, soloPendientes && styles.chipTextActive]}>
              Pendientes
            </Text>
          </Pressable>

          {categorias.map((c) => {
            const activo = categoriaSeleccionada === c.id;
            return (
              <Pressable
                key={`cat-${c.id}`}
                style={[styles.chip, activo && styles.chipActive]}
                onPress={() => setCategoriaSeleccionada(activo ? undefined : c.id)}
              >
                <Text style={[styles.chipText, activo && styles.chipTextActive]}>{c.nombre}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Filtro por Cuentas */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
          {cuentas.map((cta) => {
            const activo = cuentaSeleccionada === cta.id;
            return (
              <Pressable
                key={`cta-${cta.id}`}
                style={[styles.chip, activo && styles.chipActive]}
                onPress={() => setCuentaSeleccionada(activo ? undefined : cta.id)}
              >
                <Text style={[styles.chipText, activo && styles.chipTextActive]}>{cta.nombre}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Tarjeta resumen de la consulta actual */}
        <View style={styles.summaryBar}>
          <Text style={styles.summaryText}>
            Registros: <Text style={styles.summaryBold}>{resumenFiltro.totalRegistros}</Text>
          </Text>
          <Text style={styles.summaryText}>
            Gasto: <Text style={styles.negativo}>-{resumenFiltro.gastos.toFixed(2)} €</Text>
          </Text>
          <Text style={styles.summaryText}>
            Ingreso: <Text style={styles.positivo}>+{resumenFiltro.ingresos.toFixed(2)} €</Text>
          </Text>
        </View>
      </View>

      {/* Lista de Resultados */}
      <FlatList
        data={movimientos}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <Text style={styles.emptyText}>No hay movimientos que coincidan con este filtro.</Text>
        }
        renderItem={({ item }) => {
          const esGasto = item.tipo === 'gasto';
          const esIngreso = item.tipo === 'ingreso';
          const signo = esGasto ? '-' : esIngreso ? '+' : '⇄';

          return (
            <Pressable style={styles.row} onLongPress={() => handleOpcionesMovimiento(item)}>
              <View style={styles.rowLeft}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {item.lugar_nombre
                    ? `${item.lugar_nombre} · ${item.categoria_nombre ?? 'Sin categoría'}`
                    : item.categoria_nombre ?? 'Transferencia'}
                </Text>
                <Text style={styles.rowMeta} numberOfLines={2}>
                  {item.fecha} · {item.cuenta_nombre}
                  {item.cuenta_destino_nombre ? ` → ${item.cuenta_destino_nombre}` : ''}
                  {item.estado === 'pendiente' ? ' · [PENDIENTE]' : ''}
                  {item.nota ? `\n${item.nota}` : ''}
                  {item.etiquetas ? `\n#${item.etiquetas.replace(/, /g, ' #')}` : ''}
                </Text>
              </View>
              <Text
                style={[
                  styles.rowAmount,
                  esGasto && styles.negativo,
                  esIngreso && styles.positivo,
                ]}
              >
                {signo} {item.importe.toFixed(2)} €
              </Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0D0D0D' },
  filtersBox: {
    backgroundColor: '#141414',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#242424',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1E1E',
    borderRadius: 10,
    paddingHorizontal: 10,
    marginBottom: 8,
    gap: 8,
  },
  searchInput: { flex: 1, color: '#FFFFFF', paddingVertical: 9, fontSize: 14 },
  clearText: { color: '#C0392B', fontWeight: '600', fontSize: 13 },
  chipRow: { flexDirection: 'row', marginBottom: 6 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#1D1D1D',
    borderWidth: 1,
    borderColor: '#2C2C2C',
    marginRight: 6,
  },
  chipActive: { backgroundColor: '#50C878', borderColor: '#50C878' },
  chipWarnActive: { backgroundColor: '#FFD54F', borderColor: '#FFD54F' },
  chipText: { color: '#CCCCCC', fontSize: 12 },
  chipTextActive: { color: '#121212', fontWeight: '700' },
  summaryBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#242424',
  },
  summaryText: { color: '#A0A0A0', fontSize: 12 },
  summaryBold: { color: '#FFFFFF', fontWeight: '700' },
  listContent: { padding: 12, paddingBottom: 32 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#161616',
    padding: 13,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#222222',
  },
  rowLeft: { flex: 1, paddingRight: 10 },
  rowTitle: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  rowMeta: { color: '#8E8E93', fontSize: 12, marginTop: 3, lineHeight: 17 },
  rowAmount: { color: '#E0E0E0', fontSize: 15, fontWeight: '700' },
  negativo: { color: '#C0392B' },
  positivo: { color: '#50C878' },
  emptyText: { color: '#757575', textAlign: 'center', marginTop: 36, fontSize: 14 },
});
2. Pantalla de Ajustes y Exportación a Metabase (app/(tabs)/ajustes.tsx)
Centraliza la exportación directa hacia PC (.db nativo de SQLite y .csv desnormalizado) y formularios rápidos para dar de alta nuevas cuentas, categorías y reglas recurrentes.

TypeScript
// app/(tabs)/ajustes.tsx
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Categoria, Cuenta, FrecuenciaRecurrente, TipoCategoria, TipoCuenta } from '../../src/models';
import { catalogosService } from '../../src/services/catalogosService';
import { exportService } from '../../src/services/exportService';
import { recurrentesService } from '../../src/services/recurrentesService';

export default function AjustesScreen() {
  const [cuentas, setCuentas] = useState<Cuenta[]>([]);
  const [categorias, setCategorias] = useState<Categoria[]>([]);

  // Alta rápida de cuenta
  const [nuevaCuentaNombre, setNuevaCuentaNombre] = useState('');
  const [nuevaCuentaTipo, setNuevaCuentaTipo] = useState<TipoCuenta>('banco');
  const [nuevaCuentaSaldo, setNuevaCuentaSaldo] = useState('0');

  // Alta rápida de categoría
  const [nuevaCatNombre, setNuevaCatNombre] = useState('');
  const [nuevaCatTipo, setNuevaCatTipo] = useState<TipoCategoria>('gasto');

  // Alta rápida de recurrente
  const [recImporte, setRecImporte] = useState('');
  const [recFrecuencia, setRecFrecuencia] = useState<FrecuenciaRecurrente>('mensual');
  const [recFecha, setRecFecha] = useState(() => new Date().toISOString().slice(0, 10));
  const [recCuentaId, setRecCuentaId] = useState<number | null>(null);
  const [recCatId, setRecCatId] = useState<number | null>(null);

  const cargarDatos = useCallback(async () => {
    const [ctas, cats] = await Promise.all([
      catalogosService.getCuentas(false),
      catalogosService.getCategorias(),
    ]);
    setCuentas(ctas);
    setCategorias(cats);
    if (ctas.length > 0 && !recCuentaId) {
      setRecCuentaId(ctas[0].id);
    }
  }, [recCuentaId]);

  useFocusEffect(
    useCallback(() => {
      cargarDatos();
    }, [cargarDatos])
  );

  const handleExportarDB = async () => {
    try {
      await exportService.exportarBaseDeDatos();
    } catch (e: any) {
      Alert.alert('Error al exportar .db', e?.message ?? 'Error desconocido');
    }
  };

  const handleExportarCSV = async () => {
    try {
      await exportService.exportarCSV();
    } catch (e: any) {
      Alert.alert('Error al exportar .csv', e?.message ?? 'Error desconocido');
    }
  };

  const handleCrearCuenta = async () => {
    if (!nuevaCuentaNombre.trim()) return;
    const saldo = parseFloat(nuevaCuentaSaldo.replace(',', '.')) || 0;
    try {
      await catalogosService.crearCuenta(nuevaCuentaNombre, nuevaCuentaTipo, saldo);
      setNuevaCuentaNombre('');
      setNuevaCuentaSaldo('0');
      cargarDatos();
      Alert.alert('Cuenta creada', 'Ya puedes usarla en tus movimientos.');
    } catch {
      Alert.alert('Error', 'Ya existe una cuenta con ese nombre.');
    }
  };

  const handleCrearCategoria = async () => {
    if (!nuevaCatNombre.trim()) return;
    await catalogosService.crearCategoria(nuevaCatNombre, nuevaCatTipo);
    setNuevaCatNombre('');
    cargarDatos();
    Alert.alert('Categoría creada', 'Añadida al catálogo.');
  };

  const handleCrearRecurrente = async () => {
    const importe = parseFloat(recImporte.replace(',', '.'));
    if (isNaN(importe) || importe <= 0 || !recCuentaId) {
      Alert.alert('Datos incompletos', 'Revisa el importe y la cuenta.');
      return;
    }

    await recurrentesService.crearRecurrente({
      tipo: 'gasto',
      importe,
      cuenta_id: recCuentaId,
      categoria_id: recCatId,
      frecuencia: recFrecuencia,
      proxima_fecha: recFecha,
    });

    const ejecutados = await recurrentesService.procesarPendientes();
    setRecImporte('');
    Alert.alert(
      'Recurrente guardada',
      ejecutados > 0
        ? `Se ha generado ${ejecutados} movimiento vencido automáticamente.`
        : 'Se ejecutará en la próxima fecha programada.'
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/*Bloque Exportación Metabase*/}
      <Text style={styles.sectionTitle}>Exportar datos hacia PC (Metabase)</Text>
      <View style={styles.card}>
        <Text style={styles.helperText}>
          El archivo .db incluye tablas relacionales, índices y la vista v_movimientos_metabase lista para conectar directamente en Metabase.
        </Text>

        <Pressable style={styles.primaryBtn} onPress={handleExportarDB}>
          <Ionicons name="server-outline" size={20} color="#121212" />
          <Text style={styles.primaryBtnText}>Exportar Base de Datos (.db)</Text>
        </Pressable>

        <Pressable style={styles.secondaryBtn} onPress={handleExportarCSV}>
          <Ionicons name="document-text-outline" size={20} color="#50C878" />
          <Text style={styles.secondaryBtnText}>Exportar Tabla Plana (.csv)</Text>
        </Pressable>
      </View>

      {/* Bloque Nueva Cuenta */}
      <Text style={styles.sectionTitle}>Añadir Cuenta</Text>
      <View style={styles.card}>
        <TextInput
          style={styles.input}
          placeholder="Nombre (ej: Revolut, Hucha...)"
          placeholderTextColor="#666"
          value={nuevaCuentaNombre}
          onChangeText={setNuevaCuentaNombre}
        />
        <View style={styles.rowGap}>
          {(['banco', 'efectivo', 'tarjeta', 'ahorro'] as TipoCuenta[]).map((t) => (
            <Pressable
              key={t}
              style={[styles.miniChip, nuevaCuentaTipo === t && styles.miniChipActive]}
              onPress={() => setNuevaCuentaTipo(t)}
            >
              <Text style={[styles.miniChipText, nuevaCuentaTipo === t && styles.miniChipTextActive]}>
                {t}
              </Text>
            </Pressable>
          ))}
        </View>
        <TextInput
          style={styles.input}
          placeholder="Saldo inicial (€)"
          placeholderTextColor="#666"
          keyboardType="decimal-pad"
          value={nuevaCuentaSaldo}
          onChangeText={setNuevaCuentaSaldo}
        />
        <Pressable style={styles.actionBtn} onPress={handleCrearCuenta}>
          <Text style={styles.actionBtnText}>Guardar Cuenta</Text>
        </Pressable>
      </View>

      {/* Bloque Nueva Categoría */}
      <Text style={styles.sectionTitle}>Añadir Categoría</Text>
      <View style={styles.card}>
        <TextInput
          style={styles.input}
          placeholder="Nombre de categoría"
          placeholderTextColor="#666"
          value={nuevaCatNombre}
          onChangeText={setNuevaCatNombre}
        />
        <View style={styles.rowGap}>
          {(['gasto', 'ingreso'] as TipoCategoria[]).map((t) => (
            <Pressable
              key={t}
              style={[styles.miniChip, nuevaCatTipo === t && styles.miniChipActive]}
              onPress={() => setNuevaCatTipo(t)}
            >
              <Text style={[styles.miniChipText, nuevaCatTipo === t && styles.miniChipTextActive]}>
                {t.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable style={styles.actionBtn} onPress={handleCrearCategoria}>
          <Text style={styles.actionBtnText}>Guardar Categoría</Text>
        </Pressable>
      </View>

      {/* Bloque Gasto Recurrente */}
      <Text style={styles.sectionTitle}>Programar Gasto Recurrente</Text>
      <View style={styles.card}>
        <TextInput
          style={styles.input}
          placeholder="Importe (€) - ej: 9.99"
          placeholderTextColor="#666"
          keyboardType="decimal-pad"
          value={recImporte}
          onChangeText={setRecImporte}
        />
        <View style={styles.rowGap}>
          {(['semanal', 'mensual', 'anual'] as FrecuenciaRecurrente[]).map((f) => (
            <Pressable
              key={f}
              style={[styles.miniChip, recFrecuencia === f && styles.miniChipActive]}
              onPress={() => setRecFrecuencia(f)}
            >
              <Text style={[styles.miniChipText, recFrecuencia === f && styles.miniChipTextActive]}>
                {f}
              </Text>
            </Pressable>
          ))}
        </View>
        <TextInput
          style={styles.input}
          placeholder="Próxima fecha (YYYY-MM-DD)"
          placeholderTextColor="#666"
          value={recFecha}
          onChangeText={setRecFecha}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {categorias
            .filter((c) => c.tipo === 'gasto')
            .map((c) => (
              <Pressable
                key={`rec-cat-${c.id}`}
                style={[styles.miniChip, recCatId === c.id && styles.miniChipActive]}
                onPress={() => setRecCatId(c.id)}
              >
                <Text
                  style={[styles.miniChipText, recCatId === c.id && styles.miniChipTextActive]}
                >
                  {c.nombre}
                </Text>
              </Pressable>
            ))}
        </ScrollView>
        <Pressable style={styles.actionBtn} onPress={handleCrearRecurrente}>
          <Text style={styles.actionBtnText}>Programar Recurrente</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0D0D0D' },
  content: { padding: 16, paddingBottom: 48 },
  sectionTitle: { color: '#E0E0E0', fontSize: 16, fontWeight: '700', marginTop: 14, marginBottom: 8 },
  card: {
    backgroundColor: '#161616',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#262626',
    gap: 10,
  },
  helperText: { color: '#9E9E9E', fontSize: 13, lineHeight: 18 },
  primaryBtn: {
    flexDirection: 'row',
    backgroundColor: '#50C878',
    paddingVertical: 14,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  primaryBtnText: { color: '#121212', fontWeight: '700', fontSize: 15 },
  secondaryBtn: {
    flexDirection: 'row',
    backgroundColor: '#1E1E1E',
    paddingVertical: 13,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#50C878',
  },
  secondaryBtnText: { color: '#50C878', fontWeight: '700', fontSize: 14 },
  input: {
    backgroundColor: '#1E1E1E',
    color: '#FFFFFF',
    padding: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2E2E2E',
    fontSize: 14,
  },
  rowGap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  miniChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#202020',
    borderWidth: 1,
    borderColor: '#333',
    marginRight: 6,
  },
  miniChipActive: { backgroundColor: '#50C878', borderColor: '#50C878' },
  miniChipText: { color: '#CCCCCC', fontSize: 12 },
  miniChipTextActive: { color: '#121212', fontWeight: '700' },
  actionBtn: {
    backgroundColor: '#262626',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#3A3A3A',
  },
  actionBtnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
});
3. Puesta en marcha y conexión en Metabase
Arrancar en móvil: Ejecuta npx expo start y abre la app con Expo Go (o genera tu APK standalone con eas build -p android --profile preview para llevarla instalada sin depender del servidor Metro).

Conectar en Metabase (PC):

Exporta el archivo .db desde Ajustes → Exportar Base de Datos (.db) y guárdalo en una carpeta accesible por tu contenedor Docker de Metabase (por ejemplo, montando un volumen -v /ruta/carpeta_gastos:/data).

En Metabase: Admin → Databases → Add database → SQLite, apunta a /data/control_gastos_YYYYMMDD_HHMM.db y consulta directamente la vista v_movimientos_metabase para crear gráficos por lugar, categoria_principal, anio_mes o etiquetas.

¿Quieres que revisemos o ampliemos algún módulo concreto (como importar un .db de respaldo de vuelta al móvil, editar movimientos existentes o añadir gráficas rápidas en la pestaña Inicio)?

Has terminado el encargo original con sus 6 puntos?

Sí, los 6 puntos de la arquitectura acordada y todos los entregables técnicos están completos en los bloques anteriores:

cuentas (id, nombre, tipo, saldo_inicial, activa): Creada en src/db/schema.ts, tipada en src/models/index.ts, con CRUD y cálculo de saldo real (descontando gastos y transferencias) en src/services/movimientosService.ts y alta rápida en Ajustes.

categorias (id, nombre, padre_id, tipo, icono, color): Creada con relación jerárquica (padre_id), datos semilla iniciales (principales + subcategorías) en src/db/database.ts, filtrado por categoría padre o hija y alta en Ajustes.

lugares (id, nombre, categoria_id, es_favorito, notas): Creada con soporte de sitios favoritos, selección rápida mediante chips y alta inline en app/nuevo.tsx, además de filtro dedicado en app/(tabs)/historial.tsx con contador instantáneo de visitas y gasto acumulado.

movimientos (id, tipo, importe, fecha, hora, estado, cuenta_id, cuenta_destino_id, categoria_id, lugar_id, nota, recurrente_id): Implementada con restricciones CHECK, índices de búsqueda, soporte para gasto, ingreso y transferencia entre cuentas, estados pagado/pendiente y formulario completo en app/nuevo.tsx.

recurrentes (id, tipo, importe, cuenta_id, categoria_id, frecuencia, proxima_fecha, activa): Implementada con motor de ejecución automática (recurrentesService.procesarPendientes()) al arrancar la app en app/_layout.tsx y formulario de alta en Ajustes.

etiquetas (id, nombre) y movimiento_etiquetas (movimiento_id, etiqueta_id): Implementada la relación muchos-a-muchos con creación automática de etiquetas al guardar movimientos y concatenación en la vista SQL.

Además, se incluyen la vista v_movimientos_metabase, la estructura de carpetas completa (app/(tabs)/, app/nuevo.tsx, src/db/, src/models/, src/services/) y el servicio de exportación .db (con checkpoint WAL) y .csv (con BOM UTF-8) hacia PC.

¿Quieres que revisemos algún detalle específico o damos por cerrada esta fase?
