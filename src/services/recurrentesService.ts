import type { SQLiteDatabase } from 'expo-sqlite';
import { enTransaccion, escribir, getDatabase } from '../db/database';
import { Recurrente } from '../models';
import { hoyISO, siguienteFecha } from '../utils/fechas';
import { ErrorValidacion, validarFecha, validarOperacion } from './validacion';

export interface RecurrenteDetallado extends Recurrente {
  cuenta_nombre: string;
  categoria_nombre?: string | null;
  categoria_icono?: string | null;
  categoria_color?: string | null;
}

export interface ResultadoProcesamientoRecurrentes {
  reglasProcesadas: number;
  movimientosGenerados: number;
}

async function validarRegla<T extends Omit<Recurrente, 'id'>>(
  db: SQLiteDatabase,
  regla: T
): Promise<T> {
  if (!regla.concepto.trim()) throw new ErrorValidacion('Escribe el concepto.');
  validarFecha(regla.proxima_fecha);
  return validarOperacion(db, regla);
}

async function guardarCambios(
  db: SQLiteDatabase,
  actual: Recurrente,
  cambios: Partial<Omit<Recurrente, 'id'>>
): Promise<void> {
  const regla = await validarRegla(db, { ...actual, ...cambios });

  // A resumed rule continues from its next date and skips the paused period.
  if (!actual.activa && regla.activa) {
    const hoy = hoyISO();
    while (regla.proxima_fecha < hoy) {
      regla.proxima_fecha = siguienteFecha(
        regla.proxima_fecha,
        regla.frecuencia,
        regla.dia_ejecucion
      );
    }
  }

  await db.runAsync(
    `UPDATE recurrentes SET
      concepto = ?, tipo = ?, importe = ?, cuenta_id = ?, cuenta_destino_id = ?, categoria_id = ?,
      frecuencia = ?, dia_ejecucion = ?, proxima_fecha = ?, activa = ?
    WHERE id = ?`,
    [
      regla.concepto.trim(),
      regla.tipo,
      regla.importe,
      regla.cuenta_id,
      regla.cuenta_destino_id,
      regla.categoria_id,
      regla.frecuencia,
      regla.dia_ejecucion,
      regla.proxima_fecha,
      regla.activa,
      actual.id,
    ]
  );
}

async function obtenerRegla(db: SQLiteDatabase, id: number): Promise<Recurrente> {
  const regla = await db.getFirstAsync<Recurrente>('SELECT * FROM recurrentes WHERE id = ?', [id]);
  if (!regla) throw new ErrorValidacion('El movimiento recurrente ya no existe.');
  return regla;
}

// ============================================================================
// SERVICIO DE RECURRENTES
// ============================================================================

export const recurrentesService = {
  async listar(soloActivas: boolean = false): Promise<RecurrenteDetallado[]> {
    const db = await getDatabase();
    const where = soloActivas ? 'WHERE r.activa = 1' : '';

    return await db.getAllAsync<RecurrenteDetallado>(
      `SELECT
        r.*,
        c.nombre AS cuenta_nombre,
        cat.nombre AS categoria_nombre,
        cat.icono AS categoria_icono,
        cat.color AS categoria_color
      FROM recurrentes r
      INNER JOIN cuentas c ON r.cuenta_id = c.id
      LEFT JOIN categorias cat ON r.categoria_id = cat.id
      ${where}
      ORDER BY r.activa DESC, r.proxima_fecha ASC`
    );
  },

  async crear(data: Omit<Recurrente, 'id'>): Promise<number> {
    return enTransaccion(async (db) => {
      const regla = await validarRegla(db, data);
      const result = await db.runAsync(
        `INSERT INTO recurrentes (
          concepto, tipo, importe, cuenta_id, cuenta_destino_id, categoria_id,
          frecuencia, dia_ejecucion, proxima_fecha, activa
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          regla.concepto.trim(),
          regla.tipo,
          regla.importe,
          regla.cuenta_id,
          regla.cuenta_destino_id,
          regla.categoria_id,
          regla.frecuencia,
          regla.dia_ejecucion,
          regla.proxima_fecha,
          regla.activa,
        ]
      );
      return result.lastInsertRowId;
    });
  },

  async actualizar(id: number, data: Partial<Omit<Recurrente, 'id'>>): Promise<void> {
    await enTransaccion(async (db) => guardarCambios(db, await obtenerRegla(db, id), data));
  },

  async alternarActiva(id: number): Promise<void> {
    await enTransaccion(async (db) => {
      const regla = await obtenerRegla(db, id);
      await guardarCambios(db, regla, { activa: regla.activa ? 0 : 1 });
    });
  },

  async eliminar(id: number): Promise<void> {
    // ON DELETE SET NULL conserva los movimientos que generó
    await escribir('DELETE FROM recurrentes WHERE id = ?', [id]);
  },

  /**

- Comprueba al abrir la app todas las reglas activas cuya proxima_fecha <= hoy,
- genera los movimientos correspondientes y avanza proxima_fecha hasta el futuro.
-
- @param estadoPorDefecto 'pendiente' (para confirmar el cargo en banco) o 'pagado'
   */
  async procesarVencidos(
    estadoPorDefecto: 'pendiente' | 'pagado' = 'pendiente'
  ): Promise<ResultadoProcesamientoRecurrentes> {
    const hoy = hoyISO();

    // Reads the rules inside the transaction: two simultaneous calls must not see the same due rule.
    return enTransaccion(async (db) => {
      const vencidas = await db.getAllAsync<Recurrente>(
        'SELECT * FROM recurrentes WHERE activa = 1 AND proxima_fecha <= ?',
        [hoy]
      );
      let movimientosGenerados = 0;

      for (const regla of vencidas) {
        let fecha = regla.proxima_fecha;

        while (fecha <= hoy) {
          await db.runAsync(
            `INSERT INTO movimientos (
              tipo, importe, fecha, estado,
              cuenta_id, cuenta_destino_id, categoria_id, nota, recurrente_id
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              regla.tipo,
              regla.importe,
              fecha,
              estadoPorDefecto,
              regla.cuenta_id,
              regla.cuenta_destino_id,
              regla.categoria_id,
              regla.concepto,
              regla.id,
            ]
          );
          movimientosGenerados++;
          fecha = siguienteFecha(fecha, regla.frecuencia, regla.dia_ejecucion);
        }

        await db.runAsync('UPDATE recurrentes SET proxima_fecha = ? WHERE id = ?', [
          fecha,
          regla.id,
        ]);
      }

      return { reglasProcesadas: vencidas.length, movimientosGenerados };
    });
  },
};
