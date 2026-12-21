import { getDatabase } from '../db/database';
import { Movimiento, Etiqueta } from '../models';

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
  busquedaNota?: string;
  limite?: number;
  offset?: number;
}

export interface ResumenFiltrado {
  totalRegistros: number;
  totalGastos: number;
  totalIngresos: number;
  balanceNeto: number;
}

export interface SaldoCuenta {
  cuenta_id: number;
  nombre: string;
  tipo: string;
  saldo_inicial: number;
  saldo_actual: number;      // Solo movimientos con estado = 'pagado'
  saldo_proyectado: number;  // Incluye movimientos con estado = 'pendiente'
  total_pendiente: number;   // Diferencia neta pendiente de liquidar
}

// ============================================================================
// SERVICIO DE MOVIMIENTOS
// ============================================================================

export const movimientosService = {
  /**

- Crea un movimiento y vincula sus etiquetas en una única transacción.
   */
  async crear(data: MovimientoInput): Promise<number> {
    const db = await getDatabase();
    let nuevoId = 0;

    await db.withTransactionAsync(async () => {
      const result = await db.runAsync(
        `INSERT INTO movimientos (
          tipo, importe, fecha, hora, estado,
          cuenta_id, cuenta_destino_id, categoria_id, lugar_id, nota, recurrente_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          data.tipo,
          Math.abs(data.importe), // Guardamos importe siempre positivo; el 'tipo' define el signo
          data.fecha,
          data.hora ?? null,
          data.estado ?? 'pagado',
          data.cuenta_id,
          data.tipo === 'transferencia' ? (data.cuenta_destino_id ?? null) : null,
          data.tipo === 'transferencia' ? null : (data.categoria_id ?? null),
          data.lugar_id ?? null,
          data.nota?.trim() ?? null,
          data.recurrente_id ?? null,
        ]
      );

      nuevoId = result.lastInsertRowId;

      if (data.etiquetaIds && data.etiquetaIds.length > 0) {
        const idsUnicos = [...new Set(data.etiquetaIds)];
        for (const etiquetaId of idsUnicos) {
          await db.runAsync(
            'INSERT INTO movimiento_etiquetas (movimiento_id, etiqueta_id) VALUES (?, ?)',
            [nuevoId, etiquetaId]
          );
        }
      }
    });

    return nuevoId;
  },

  /**

- Actualiza un movimiento existente y sincroniza sus etiquetas si se proporcionan.
   */
  async actualizar(id: number, data: Partial<MovimientoInput>): Promise<void> {
    const db = await getDatabase();

    await db.withTransactionAsync(async () => {
      const campos: string[] = [];
      const valores: any[] = [];

      if (data.tipo !== undefined) {
        campos.push('tipo = ?');
        valores.push(data.tipo);
      }
      if (data.importe !== undefined) {
        campos.push('importe = ?');
        valores.push(Math.abs(data.importe));
      }
      if (data.fecha !== undefined) {
        campos.push('fecha = ?');
        valores.push(data.fecha);
      }
      if (data.hora !== undefined) {
        campos.push('hora = ?');
        valores.push(data.hora);
      }
      if (data.estado !== undefined) {
        campos.push('estado = ?');
        valores.push(data.estado);
      }
      if (data.cuenta_id !== undefined) {
        campos.push('cuenta_id = ?');
        valores.push(data.cuenta_id);
      }
      if (data.cuenta_destino_id !== undefined) {
        campos.push('cuenta_destino_id = ?');
        valores.push(data.cuenta_destino_id);
      }
      if (data.categoria_id !== undefined) {
        campos.push('categoria_id = ?');
        valores.push(data.categoria_id);
      }
      if (data.lugar_id !== undefined) {
        campos.push('lugar_id = ?');
        valores.push(data.lugar_id);
      }
      if (data.nota !== undefined) {
        campos.push('nota = ?');
        valores.push(data.nota ? data.nota.trim() : null);
      }

      if (campos.length > 0) {
        valores.push(id);
        await db.runAsync(`UPDATE movimientos SET ${campos.join(', ')} WHERE id = ?`, valores);
      }

      // Sincronizar etiquetas si viene el array en el payload
      if (data.etiquetaIds !== undefined) {
        await db.runAsync('DELETE FROM movimiento_etiquetas WHERE movimiento_id = ?', [id]);
        const idsUnicos = [...new Set(data.etiquetaIds)];
        for (const etiquetaId of idsUnicos) {
          await db.runAsync(
            'INSERT INTO movimiento_etiquetas (movimiento_id, etiqueta_id) VALUES (?, ?)',
            [id, etiquetaId]
          );
        }
      }
    });
  },

  /**

- Marca un movimiento pendiente como pagado (o viceversa).
   */
  async cambiarEstado(id: number, estado: 'pagado' | 'pendiente'): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('UPDATE movimientos SET estado = ? WHERE id = ?', [estado, id]);
  },

  /**

- Elimina un movimiento y sus relaciones en movimiento_etiquetas.
   */
  async eliminar(id: number): Promise<void> {
    const db = await getDatabase();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM movimiento_etiquetas WHERE movimiento_id = ?', [id]);
      await db.runAsync('DELETE FROM movimientos WHERE id = ?', [id]);
    });
  },

  /**

- Lista movimientos con datos relacionados (cuenta, categoría, lugar, etiquetas)
- aplicando filtros dinámicos.
   */
  async listar(filtros: FiltrosMovimiento = {}): Promise<MovimientoDetallado[]> {
    const db = await getDatabase();
    const { whereClause, params } = this._construirWhere(filtros);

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
    const { whereClause, params } = this._construirWhere(filtros);

    const sql = `
      SELECT
        COUNT(m.id) AS totalRegistros,
        COALESCE(SUM(CASE WHEN m.tipo = 'gasto' THEN m.importe ELSE 0 END), 0) AS totalGastos,
        COALESCE(SUM(CASE WHEN m.tipo = 'ingreso' THEN m.importe ELSE 0 END), 0) AS totalIngresos
      FROM movimientos m
      ${whereClause}
    `;

    const res = await db.getFirstAsync<{
      totalRegistros: number;
      totalGastos: number;
      totalIngresos: number;
    }>(sql, params);

    const totalGastos = res?.totalGastos ?? 0;
    const totalIngresos = res?.totalIngresos ?? 0;

    return {
      totalRegistros: res?.totalRegistros ?? 0,
      totalGastos,
      totalIngresos,
      balanceNeto: totalIngresos - totalGastos,
    };
  },

  /**

- Calcula el saldo real ('pagado') y proyectado ('pagado' + 'pendiente')
- de cada cuenta activa (o de todas si soloActivas = false).
   */
  async obtenerSaldosCuentas(soloActivas: boolean = true): Promise<SaldoCuenta[]> {
    const db = await getDatabase();
    const filtroActiva = soloActivas ? 'WHERE c.activa = 1' : '';

    const sql = `
      SELECT
        c.id AS cuenta_id,
        c.nombre,
        c.tipo,
        c.saldo_inicial,
        -- Movimientos pagados
        c.saldo_inicial + COALESCE(SUM(
          CASE
            WHEN m.estado = 'pagado' AND m.tipo = 'ingreso' AND m.cuenta_id = c.id THEN m.importe
            WHEN m.estado = 'pagado' AND m.tipo = 'gasto' AND m.cuenta_id = c.id THEN -m.importe
            WHEN m.estado = 'pagado' AND m.tipo = 'transferencia' AND m.cuenta_id = c.id THEN -m.importe
            WHEN m.estado = 'pagado' AND m.tipo = 'transferencia' AND m.cuenta_destino_id = c.id THEN m.importe
            ELSE 0
          END
        ), 0) AS saldo_actual,
        -- Todos los movimientos (pagados + pendientes)
        c.saldo_inicial + COALESCE(SUM(
          CASE
            WHEN m.tipo = 'ingreso' AND m.cuenta_id = c.id THEN m.importe
            WHEN m.tipo = 'gasto' AND m.cuenta_id = c.id THEN -m.importe
            WHEN m.tipo = 'transferencia' AND m.cuenta_id = c.id THEN -m.importe
            WHEN m.tipo = 'transferencia' AND m.cuenta_destino_id = c.id THEN m.importe
            ELSE 0
          END
        ), 0) AS saldo_proyectado
      FROM cuentas c
      LEFT JOIN movimientos m ON (m.cuenta_id = c.id OR m.cuenta_destino_id = c.id)
      ${filtroActiva}
      GROUP BY c.id
      ORDER BY c.id ASC
    `;

    const filas = await db.getAllAsync<Omit<SaldoCuenta, 'total_pendiente'>>(sql);

    return filas.map((f) => ({
      ...f,
      saldo_actual: Number(f.saldo_actual.toFixed(2)),
      saldo_proyectado: Number(f.saldo_proyectado.toFixed(2)),
      total_pendiente: Number((f.saldo_proyectado - f.saldo_actual).toFixed(2)),
    }));
  },

  /**

- Helper privado para construir cláusulas WHERE dinámicas y seguras.
   */
  _construirWhere(filtros: FiltrosMovimiento): { whereClause: string; params: any[] } {
    const condiciones: string[] = [];
    const params: any[] = [];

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
    if (filtros.busquedaNota && filtros.busquedaNota.trim() !== '') {
      condiciones.push('m.nota LIKE ?');
      params.push(`%${filtros.busquedaNota.trim()}%`);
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
  },
};
