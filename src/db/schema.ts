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
