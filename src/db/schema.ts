const TRANSFER_CHECK = `CHECK (
    (tipo = 'transferencia' AND cuenta_destino_id IS NOT NULL
      AND cuenta_destino_id <> cuenta_id AND categoria_id IS NULL)
    OR (tipo <> 'transferencia' AND cuenta_destino_id IS NULL)
  )`;

// Raise it with every schema change, and add the matching migration in database.ts.
export const SCHEMA_VERSION = 1;

// Amounts are integer cents. Only the *_metabase views convert them to euros.
export const SCHEMA_SQL = `
CREATE TABLE cuentas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE,
  tipo TEXT NOT NULL DEFAULT 'banco',
  saldo_inicial INTEGER NOT NULL DEFAULT 0 CHECK (typeof(saldo_inicial) = 'integer'),
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1))
);

CREATE TABLE categorias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  padre_id INTEGER NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('gasto', 'ingreso')),
  icono TEXT NULL,
  color TEXT NULL,
  FOREIGN KEY (padre_id) REFERENCES categorias(id) ON DELETE RESTRICT
);

CREATE TABLE lugares (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE,
  categoria_id INTEGER NULL,
  es_favorito INTEGER NOT NULL DEFAULT 0 CHECK (es_favorito IN (0, 1)),
  notas TEXT NULL,
  FOREIGN KEY (categoria_id) REFERENCES categorias(id) ON DELETE SET NULL
);

CREATE TABLE recurrentes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  concepto TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('gasto', 'ingreso', 'transferencia')),
  importe INTEGER NOT NULL CHECK (typeof(importe) = 'integer' AND importe > 0),
  cuenta_id INTEGER NOT NULL,
  cuenta_destino_id INTEGER NULL,
  categoria_id INTEGER NULL,
  frecuencia TEXT NOT NULL CHECK (frecuencia IN ('diaria', 'semanal', 'mensual', 'anual')),
  -- Day that monthly and yearly rules return to after a shorter month
  dia_ejecucion INTEGER NOT NULL CHECK (dia_ejecucion BETWEEN 1 AND 31),
  proxima_fecha TEXT NOT NULL CHECK (date(proxima_fecha) IS proxima_fecha),
  activa INTEGER NOT NULL DEFAULT 1 CHECK (activa IN (0, 1)),
  FOREIGN KEY (cuenta_id) REFERENCES cuentas(id) ON DELETE RESTRICT,
  FOREIGN KEY (cuenta_destino_id) REFERENCES cuentas(id) ON DELETE RESTRICT,
  FOREIGN KEY (categoria_id) REFERENCES categorias(id) ON DELETE RESTRICT,
  ${TRANSFER_CHECK}
);

CREATE TABLE movimientos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tipo TEXT NOT NULL CHECK (tipo IN ('gasto', 'ingreso', 'transferencia')),
  importe INTEGER NOT NULL CHECK (typeof(importe) = 'integer' AND importe > 0),
  fecha TEXT NOT NULL CHECK (date(fecha) IS fecha),
  hora TEXT NULL CHECK (hora IS NULL OR strftime('%H:%M', hora) IS hora),
  estado TEXT NOT NULL DEFAULT 'pagado' CHECK (estado IN ('pagado', 'pendiente')),
  cuenta_id INTEGER NOT NULL,
  cuenta_destino_id INTEGER NULL,
  categoria_id INTEGER NULL,
  lugar_id INTEGER NULL,
  nota TEXT NULL,
  recurrente_id INTEGER NULL,
  FOREIGN KEY (cuenta_id) REFERENCES cuentas(id) ON DELETE RESTRICT,
  FOREIGN KEY (cuenta_destino_id) REFERENCES cuentas(id) ON DELETE RESTRICT,
  FOREIGN KEY (categoria_id) REFERENCES categorias(id) ON DELETE RESTRICT,
  FOREIGN KEY (lugar_id) REFERENCES lugares(id) ON DELETE SET NULL,
  FOREIGN KEY (recurrente_id) REFERENCES recurrentes(id) ON DELETE SET NULL,
  ${TRANSFER_CHECK}
);

CREATE TABLE etiquetas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE
);

CREATE TABLE movimiento_etiquetas (
  movimiento_id INTEGER NOT NULL,
  etiqueta_id INTEGER NOT NULL,
  PRIMARY KEY (movimiento_id, etiqueta_id),
  FOREIGN KEY (movimiento_id) REFERENCES movimientos(id) ON DELETE CASCADE,
  FOREIGN KEY (etiqueta_id) REFERENCES etiquetas(id) ON DELETE CASCADE
);

-- Índices para acelerar filtros en la app y en Metabase
CREATE INDEX idx_movimientos_fecha ON movimientos(fecha);
CREATE INDEX idx_movimientos_cuenta ON movimientos(cuenta_id);
CREATE INDEX idx_movimientos_categoria ON movimientos(categoria_id);
CREATE INDEX idx_movimientos_lugar ON movimientos(lugar_id);
CREATE INDEX idx_movimientos_estado ON movimientos(estado);

-- Vista desnormalizada lista para Metabase y exportación CSV
CREATE VIEW v_movimientos_metabase AS
SELECT
  m.id,
  m.fecha,
  substr(m.fecha, 1, 7) AS anio_mes,
  m.hora,
  m.tipo,
  m.estado,
  m.importe / 100.0 AS importe,
  -- Paid income and expenses only; transfers move money between accounts
  CASE
    WHEN m.estado = 'pendiente' THEN 0
    WHEN m.tipo = 'gasto' THEN -m.importe / 100.0
    WHEN m.tipo = 'ingreso' THEN m.importe / 100.0
    ELSE 0
  END AS impacto_neto,
  c_origen.nombre AS cuenta,
  c_origen.tipo AS tipo_cuenta,
  c_destino.nombre AS cuenta_destino,
  COALESCE(cat_padre.nombre, cat.nombre) AS categoria_principal,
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

-- Balance per account in cents: saldo_actual counts paid transactions only
CREATE VIEW v_saldos_cuentas AS
SELECT
  c.id AS cuenta_id,
  c.nombre,
  c.tipo,
  c.activa,
  c.saldo_inicial,
  c.saldo_inicial + COALESCE(SUM(a.importe) FILTER (WHERE a.estado = 'pagado'), 0) AS saldo_actual,
  c.saldo_inicial + COALESCE(SUM(a.importe), 0) AS saldo_proyectado
FROM cuentas c
LEFT JOIN (
  SELECT cuenta_id, estado, CASE tipo WHEN 'ingreso' THEN importe ELSE -importe END AS importe
  FROM movimientos
  UNION ALL
  SELECT cuenta_destino_id, estado, importe FROM movimientos WHERE tipo = 'transferencia'
) a ON a.cuenta_id = c.id
GROUP BY c.id;

CREATE VIEW v_saldos_metabase AS
SELECT
  nombre AS cuenta,
  tipo AS tipo_cuenta,
  activa,
  saldo_inicial / 100.0 AS saldo_inicial,
  saldo_actual / 100.0 AS saldo_actual,
  saldo_proyectado / 100.0 AS saldo_proyectado
FROM v_saldos_cuentas;
`;
