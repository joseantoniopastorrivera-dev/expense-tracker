import type { SQLiteBindValue, SQLiteDatabase } from 'expo-sqlite';
import { enTransaccion, escribir, getDatabase } from '../db/database';
import { Movimiento, Etiqueta } from '../models';
import { esHoraValida } from '../utils/fechas';
import { normalizarTexto } from '../utils/texto';
import { ErrorValidacion, validarFecha, validarOperacion } from './validacion';

// ============================================================================
// TIPOS AUXILIARES DEL SERVICIO
// ============================================================================

export interface MovimientoInput extends Omit<Movimiento, 'id'> {
  etiquetaIds?: number[]; // IDs de etiquetas asociadas al movimiento
}

export interface MovimientoDetallado extends Movimiento {
  cuenta_nombre: string;
  cuenta_destino_nombre?: string | null;
  categoria_nombre?: string | null;
  categoria_icono?: string | null;
  categoria_color?: string | null;
  lugar_nombre?: string | null;
  etiquetas: Etiqueta[];
}

export interface FiltrosMovimiento {
  id?: number;
  fechaDesde?: string; // YYYY-MM-DD
  fechaHasta?: string; // YYYY-MM-DD
  tipo?: 'gasto' | 'ingreso' | 'transferencia';
  estado?: 'pagado' | 'pendiente';
  cuentaId?: number;
  categoriaId?: number;
  incluirSubcategorias?: boolean; // Si true, incluye movimientos de categorías hijas
  lugarId?: number;
  etiquetaIds?: number[]; // Filtra movimientos que contengan AL MENOS una de estas etiquetas (o todas si modoEtiquetas = 'AND')
  modoEtiquetas?: 'OR' | 'AND';
  busqueda?: string; // Busca en nota, lugar y categoría, sin distinguir tildes ni mayúsculas
  limite?: number;
  offset?: number;
}

export interface ResumenFiltrado {
  totalRegistros: number;
  // Solo movimientos con estado = 'pagado', igual que saldo_actual
  totalGastos: number;
  totalIngresos: number;
  balanceNeto: number;
  // Los movimientos con estado = 'pendiente' van aparte
  registrosPendientes: number;
  gastosPendientes: number;
  ingresosPendientes: number;
}

export interface SaldoCuenta {
  cuenta_id: number;
  nombre: string;
  tipo: string;
  activa: number;
  saldo_inicial: number;
  saldo_actual: number;      // Solo movimientos con estado = 'pagado'
  saldo_proyectado: number;  // Incluye movimientos con estado = 'pendiente'
  total_pendiente: number;   // Diferencia neta pendiente de liquidar
}

// ============================================================================
// HELPERS PRIVADOS
// ============================================================================

async function validarMovimiento<T extends Omit<Movimiento, 'id'>>(
  db: SQLiteDatabase,
  data: T
): Promise<T> {
  validarFecha(data.fecha);
  if (data.hora !== null && !esHoraValida(data.hora)) {
    throw new ErrorValidacion('La hora no existe o no tiene el formato HH:MM.');
  }
  return validarOperacion(db, data);
}

async function vincularEtiquetas(
  db: SQLiteDatabase,
  movimientoId: number,
  etiquetaIds: number[]
): Promise<void> {
  for (const etiquetaId of new Set(etiquetaIds)) {
    await db.runAsync(
      'INSERT INTO movimiento_etiquetas (movimiento_id, etiqueta_id) VALUES (?, ?)',
      [movimientoId, etiquetaId]
    );
  }
}

// SQLite cannot ignore accents, so the text comparison runs in JavaScript.
async function buscarIds(db: SQLiteDatabase, busqueda: string): Promise<number[]> {
  const texto = normalizarTexto(busqueda);
  const filas = await db.getAllAsync<{ id: number } & Record<string, string | number | null>>(
    `SELECT m.id, m.nota, l.nombre AS lugar, cat.nombre AS categoria, padre.nombre AS principal
     FROM movimientos m
     LEFT JOIN lugares l ON m.lugar_id = l.id
     LEFT JOIN categorias cat ON m.categoria_id = cat.id
     LEFT JOIN categorias padre ON cat.padre_id = padre.id`
  );
  return filas
    .filter(({ id, ...campos }) =>
      Object.values(campos).some((v) => v !== null && normalizarTexto(String(v)).includes(texto))
    )
    .map(({ id }) => id);
}

// Construye cláusulas WHERE dinámicas y seguras.
async function construirWhere(
  db: SQLiteDatabase,
  filtros: FiltrosMovimiento
): Promise<{ whereClause: string; params: SQLiteBindValue[] }> {
  const condiciones: string[] = [];
  const params: SQLiteBindValue[] = [];

  if (filtros.id !== undefined) {
    condiciones.push('m.id = ?');
    params.push(filtros.id);
  }
  if (filtros.fechaDesde) {
    condiciones.push('m.fecha >= ?');
    params.push(filtros.fechaDesde);
  }
  if (filtros.fechaHasta) {
    condiciones.push('m.fecha <= ?');
    params.push(filtros.fechaHasta);
  }
  if (filtros.tipo) {
    condiciones.push('m.tipo = ?');
    params.push(filtros.tipo);
  }
  if (filtros.estado) {
    condiciones.push('m.estado = ?');
    params.push(filtros.estado);
  }
  if (filtros.cuentaId) {
    condiciones.push('(m.cuenta_id = ? OR m.cuenta_destino_id = ?)');
    params.push(filtros.cuentaId, filtros.cuentaId);
  }
  if (filtros.categoriaId) {
    if (filtros.incluirSubcategorias) {
      condiciones.push(
        '(m.categoria_id = ? OR m.categoria_id IN (SELECT id FROM categorias WHERE padre_id = ?))'
      );
      params.push(filtros.categoriaId, filtros.categoriaId);
    } else {
      condiciones.push('m.categoria_id = ?');
      params.push(filtros.categoriaId);
    }
  }
  if (filtros.lugarId) {
    condiciones.push('m.lugar_id = ?');
    params.push(filtros.lugarId);
  }
  if (filtros.busqueda?.trim()) {
    // One JSON parameter holds any number of ids, past SQLite's limit of placeholders.
    condiciones.push('m.id IN (SELECT value FROM json_each(?))');
    params.push(JSON.stringify(await buscarIds(db, filtros.busqueda.trim())));
  }
  if (filtros.etiquetaIds && filtros.etiquetaIds.length > 0) {
    const idsUnicos = [...new Set(filtros.etiquetaIds)];
    const placeholders = idsUnicos.map(() => '?').join(',');

    if (filtros.modoEtiquetas === 'AND') {
      condiciones.push(`
        m.id IN (
          SELECT movimiento_id
          FROM movimiento_etiquetas
          WHERE etiqueta_id IN (${placeholders})
          GROUP BY movimiento_id
          HAVING COUNT(DISTINCT etiqueta_id) = ?
        )
      `);
      params.push(...idsUnicos, idsUnicos.length);
    } else {
      condiciones.push(`
        m.id IN (
          SELECT DISTINCT movimiento_id
          FROM movimiento_etiquetas
          WHERE etiqueta_id IN (${placeholders})
        )
      `);
      params.push(...idsUnicos);
    }
  }

  const whereClause = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
  return { whereClause, params };
}

// ============================================================================
// SERVICIO DE MOVIMIENTOS
// ============================================================================

export const movimientosService = {
  /**

- Crea un movimiento y vincula sus etiquetas en una única transacción.
   */
  async crear(data: MovimientoInput): Promise<number> {
    return enTransaccion(async (db) => {
      const mov = await validarMovimiento(db, data);
      const { lastInsertRowId: id } = await db.runAsync(
        `INSERT INTO movimientos (
          tipo, importe, fecha, hora, estado,
          cuenta_id, cuenta_destino_id, categoria_id, lugar_id, nota, recurrente_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          mov.tipo,
          mov.importe,
          mov.fecha,
          mov.hora,
          mov.estado,
          mov.cuenta_id,
          mov.cuenta_destino_id,
          mov.categoria_id,
          mov.lugar_id,
          mov.nota?.trim() || null,
          mov.recurrente_id,
        ]
      );
      await vincularEtiquetas(db, id, data.etiquetaIds ?? []);
      return id;
    });
  },

  /**

- Actualiza un movimiento existente y sincroniza sus etiquetas si se proporcionan.
- Valida el movimiento completo, porque un cambio parcial (p. ej. solo el tipo)
- puede contradecir los campos que ya estaban guardados.
   */
  async actualizar(id: number, data: Partial<MovimientoInput>): Promise<void> {
    await enTransaccion(async (db) => {
      const actual = await db.getFirstAsync<Movimiento>('SELECT * FROM movimientos WHERE id = ?', [
        id,
      ]);
      if (!actual) throw new ErrorValidacion('El movimiento ya no existe.');

      const mov = await validarMovimiento(db, { ...actual, ...data });
      await db.runAsync(
        `UPDATE movimientos SET
          tipo = ?, importe = ?, fecha = ?, hora = ?, estado = ?,
          cuenta_id = ?, cuenta_destino_id = ?, categoria_id = ?, lugar_id = ?, nota = ?
        WHERE id = ?`,
        [
          mov.tipo,
          mov.importe,
          mov.fecha,
          mov.hora,
          mov.estado,
          mov.cuenta_id,
          mov.cuenta_destino_id,
          mov.categoria_id,
          mov.lugar_id,
          mov.nota?.trim() || null,
          id,
        ]
      );

      if (data.etiquetaIds !== undefined) {
        await db.runAsync('DELETE FROM movimiento_etiquetas WHERE movimiento_id = ?', [id]);
        await vincularEtiquetas(db, id, data.etiquetaIds);
      }
    });
  },

  /**

- Marca un movimiento pendiente como pagado (o viceversa).
   */
  async cambiarEstado(id: number, estado: 'pagado' | 'pendiente'): Promise<void> {
    const { changes } = await escribir('UPDATE movimientos SET estado = ? WHERE id = ?', [
      estado,
      id,
    ]);
    if (changes === 0) throw new ErrorValidacion('El movimiento ya no existe.');
  },

  /**

- Elimina un movimiento y sus relaciones en movimiento_etiquetas.
   */
  async eliminar(id: number): Promise<void> {
    // ON DELETE CASCADE borra también sus filas en movimiento_etiquetas
    await escribir('DELETE FROM movimientos WHERE id = ?', [id]);
  },

  async obtenerPorId(id: number): Promise<MovimientoDetallado | null> {
    return (await movimientosService.listar({ id }))[0] ?? null;
  },

  /**

- Lista movimientos con datos relacionados (cuenta, categoría, lugar, etiquetas)
- aplicando filtros dinámicos.
   */
  async listar(filtros: FiltrosMovimiento = {}): Promise<MovimientoDetallado[]> {
    const db = await getDatabase();
    const { whereClause, params } = await construirWhere(db, filtros);

    let limitClause = '';
    const queryParams = [...params];

    if (filtros.limite !== undefined) {
      limitClause += ' LIMIT ?';
      queryParams.push(filtros.limite);
      if (filtros.offset !== undefined) {
        limitClause += ' OFFSET ?';
        queryParams.push(filtros.offset);
      }
    }

    const sql = `
      SELECT
        m.*,
        c.nombre AS cuenta_nombre,
        cd.nombre AS cuenta_destino_nombre,
        cat.nombre AS categoria_nombre,
        cat.icono AS categoria_icono,
        cat.color AS categoria_color,
        l.nombre AS lugar_nombre
      FROM movimientos m
      INNER JOIN cuentas c ON m.cuenta_id = c.id
      LEFT JOIN cuentas cd ON m.cuenta_destino_id = cd.id
      LEFT JOIN categorias cat ON m.categoria_id = cat.id
      LEFT JOIN lugares l ON m.lugar_id = l.id
      ${whereClause}
      ORDER BY m.fecha DESC, COALESCE(m.hora, '00:00') DESC, m.id DESC
      ${limitClause}
    `;

    const filas = await db.getAllAsync<Omit<MovimientoDetallado, 'etiquetas'>>(sql, queryParams);

    if (filas.length === 0) return [];

    // Cargar etiquetas de los movimientos recuperados en una sola consulta (evita N+1)
    const movIds = filas.map((f) => f.id);
    const placeholders = movIds.map(() => '?').join(',');
    const etiquetasRows = await db.getAllAsync<{
      movimiento_id: number;
      id: number;
      nombre: string;
    }>(
      `SELECT me.movimiento_id, e.id, e.nombre
       FROM movimiento_etiquetas me
       INNER JOIN etiquetas e ON me.etiqueta_id = e.id
       WHERE me.movimiento_id IN (${placeholders})
       ORDER BY e.nombre ASC`,
      movIds
    );

    const mapaEtiquetas = new Map<number, Etiqueta[]>();
    for (const row of etiquetasRows) {
      const lista = mapaEtiquetas.get(row.movimiento_id) ?? [];
      lista.push({ id: row.id, nombre: row.nombre });
      mapaEtiquetas.set(row.movimiento_id, lista);
    }

    return filas.map((fila) => ({
      ...fila,
      etiquetas: mapaEtiquetas.get(fila.id) ?? [],
    }));
  },

  /**

- Devuelve métricas agregadas (nº de veces, total gastado, total ingresado)
- para los filtros activos. Ideal para consultas por lugar/vinoteca o etiqueta.
   */
  async obtenerResumenFiltrado(filtros: FiltrosMovimiento = {}): Promise<ResumenFiltrado> {
    const db = await getDatabase();
    const { whereClause, params } = await construirWhere(db, filtros);

    const sql = `
      SELECT
        COUNT(*) AS totalRegistros,
        COALESCE(SUM(m.importe) FILTER (WHERE m.estado = 'pagado' AND m.tipo = 'gasto'), 0) AS totalGastos,
        COALESCE(SUM(m.importe) FILTER (WHERE m.estado = 'pagado' AND m.tipo = 'ingreso'), 0) AS totalIngresos,
        COUNT(*) FILTER (WHERE m.estado = 'pendiente') AS registrosPendientes,
        COALESCE(SUM(m.importe) FILTER (WHERE m.estado = 'pendiente' AND m.tipo = 'gasto'), 0) AS gastosPendientes,
        COALESCE(SUM(m.importe) FILTER (WHERE m.estado = 'pendiente' AND m.tipo = 'ingreso'), 0) AS ingresosPendientes
      FROM movimientos m
      ${whereClause}
    `;

    const res = await db.getFirstAsync<Omit<ResumenFiltrado, 'balanceNeto'>>(sql, params);
    if (!res) throw new Error('SQLite no devolvió el resumen.');

    return { ...res, balanceNeto: res.totalIngresos - res.totalGastos };
  },

  /**

- Calcula el saldo real ('pagado') y proyectado ('pagado' + 'pendiente')
- de cada cuenta activa. Una cuenta desactivada sigue apareciendo mientras tenga
- dinero, para que la suma sea el total real.
   */
  async obtenerSaldosCuentas(): Promise<SaldoCuenta[]> {
    const db = await getDatabase();
    return await db.getAllAsync<SaldoCuenta>(
      `SELECT
        cuenta_id, nombre, tipo, activa, saldo_inicial, saldo_actual, saldo_proyectado,
        saldo_proyectado - saldo_actual AS total_pendiente
      FROM v_saldos_cuentas
      WHERE activa = 1 OR saldo_actual <> 0
      ORDER BY cuenta_id ASC`
    );
  },
};
