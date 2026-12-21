import { getDatabase } from '../db/database';
import { Recurrente } from '../models';

export type FrecuenciaRecurrente =
  | 'diaria'
  | 'semanal'
  | 'quincenal'
  | 'mensual'
  | 'bimestral'
  | 'trimestral'
  | 'semestral'
  | 'anual';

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

// ============================================================================
// HELPERS DE FECHA (YYYY-MM-DD en hora local, sin desfases UTC)
// ============================================================================

function obtenerHoyLocal(): string {
  const ahora = new Date();
  const y = ahora.getFullYear();
  const m = String(ahora.getMonth() + 1).padStart(2, '0');
  const d = String(ahora.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**

- Calcula la siguiente fecha YYYY-MM-DD evitando desbordamientos de fin de mes
- (ej. 31 enero + 1 mes -> 28/29 febrero en lugar de marzo). Las reglas por meses
- vuelven a diaEjecucion en cuanto el mes lo permite (28 febrero -> 31 marzo).
 */
function calcularSiguienteFecha(
  fechaStr: string,
  frecuencia: string,
  diaEjecucion: number
): string {
  const [anioStr, mesStr, diaStr] = fechaStr.split('-');
  let anio = parseInt(anioStr, 10);
  let mes = parseInt(mesStr, 10) - 1; // 0-indexed
  const diaOriginal = parseInt(diaStr, 10);

  const sumarMeses = (cantidad: number) => {
    const totalMeses = mes + cantidad;
    const nuevoAnio = anio + Math.floor(totalMeses / 12);
    const nuevoMes = ((totalMeses % 12) + 12) % 12;
    // Último día del mes destino
    const ultimoDiaMes = new Date(nuevoAnio, nuevoMes + 1, 0).getDate();
    const diaAjustado = Math.min(diaEjecucion, ultimoDiaMes);
    return `${nuevoAnio}-${String(nuevoMes + 1).padStart(2, '0')}-${String(diaAjustado).padStart(2, '0')}`;
  };

  const sumarDias = (dias: number) => {
    const fecha = new Date(anio, mes, diaOriginal + dias);
    const y = fecha.getFullYear();
    const m = String(fecha.getMonth() + 1).padStart(2, '0');
    const d = String(fecha.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  switch (frecuencia.toLowerCase()) {
    case 'diaria':
      return sumarDias(1);
    case 'semanal':
      return sumarDias(7);
    case 'quincenal':
      return sumarDias(15);
    case 'mensual':
      return sumarMeses(1);
    case 'bimestral':
      return sumarMeses(2);
    case 'trimestral':
      return sumarMeses(3);
    case 'semestral':
      return sumarMeses(6);
    case 'anual':
      return sumarMeses(12);
    default:
      // Fallback seguro a mensual si llega un valor no estándar
      return sumarMeses(1);
  }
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
    const db = await getDatabase();
    const result = await db.runAsync(
      `INSERT INTO recurrentes (
        concepto, tipo, importe, cuenta_id, cuenta_destino_id, categoria_id,
        frecuencia, dia_ejecucion, proxima_fecha, activa
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.concepto.trim(),
        data.tipo,
        Math.abs(data.importe),
        data.cuenta_id,
        data.cuenta_destino_id ?? null,
        data.categoria_id ?? null,
        data.frecuencia,
        data.dia_ejecucion,
        data.proxima_fecha,
        data.activa ?? 1,
      ]
    );
    return result.lastInsertRowId;
  },

  async actualizar(id: number, data: Partial<Omit<Recurrente, 'id'>>): Promise<void> {
    const db = await getDatabase();
    const campos: string[] = [];
    const valores: any[] = [];

    if (data.concepto !== undefined) {
      campos.push('concepto = ?');
      valores.push(data.concepto.trim());
    }
    if (data.tipo !== undefined) {
      campos.push('tipo = ?');
      valores.push(data.tipo);
    }
    if (data.importe !== undefined) {
      campos.push('importe = ?');
      valores.push(Math.abs(data.importe));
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
    if (data.frecuencia !== undefined) {
      campos.push('frecuencia = ?');
      valores.push(data.frecuencia);
    }
    if (data.dia_ejecucion !== undefined) {
      campos.push('dia_ejecucion = ?');
      valores.push(data.dia_ejecucion);
    }
    if (data.proxima_fecha !== undefined) {
      campos.push('proxima_fecha = ?');
      valores.push(data.proxima_fecha);
    }
    if (data.activa !== undefined) {
      campos.push('activa = ?');
      valores.push(data.activa);
    }

    if (campos.length === 0) return;
    valores.push(id);

    await db.runAsync(`UPDATE recurrentes SET ${campos.join(', ')} WHERE id = ?`, valores);
  },

  async alternarActiva(id: number): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      'UPDATE recurrentes SET activa = CASE WHEN activa = 1 THEN 0 ELSE 1 END WHERE id = ?',
      [id]
    );
  },

  async eliminar(id: number): Promise<void> {
    const db = await getDatabase();
    await db.withTransactionAsync(async () => {
      // Desvincular movimientos históricos para conservar el registro sin romper FK
      await db.runAsync('UPDATE movimientos SET recurrente_id = NULL WHERE recurrente_id = ?', [id]);
      await db.runAsync('DELETE FROM recurrentes WHERE id = ?', [id]);
    });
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
    const db = await getDatabase();
    const hoy = obtenerHoyLocal();

    const vencidas = await db.getAllAsync<Recurrente>(
      'SELECT * FROM recurrentes WHERE activa = 1 AND proxima_fecha <= ?',
      [hoy]
    );

    if (vencidas.length === 0) {
      return { reglasProcesadas: 0, movimientosGenerados: 0 };
    }

    let movimientosGenerados = 0;

    await db.withTransactionAsync(async () => {
      for (const regla of vencidas) {
        let fechaIteracion = regla.proxima_fecha;
        let iteracionesSeguridad = 0;
        const MAX_ITERACIONES = 365; // Evita bucles infinitos ante datos corruptos

        while (fechaIteracion <= hoy && iteracionesSeguridad < MAX_ITERACIONES) {
          await db.runAsync(
            `INSERT INTO movimientos (
              tipo, importe, fecha, hora, estado,
              cuenta_id, cuenta_destino_id, categoria_id, lugar_id, nota, recurrente_id
            ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, NULL, ?, ?)`,
            [
              regla.tipo,
              regla.importe,
              fechaIteracion,
              estadoPorDefecto,
              regla.cuenta_id,
              regla.cuenta_destino_id,
              regla.categoria_id,
              regla.concepto,
              regla.id,
            ]
          );

          movimientosGenerados++;
          fechaIteracion = calcularSiguienteFecha(
            fechaIteracion,
            regla.frecuencia,
            regla.dia_ejecucion
          );
          iteracionesSeguridad++;
        }

        // Guardar la próxima fecha futura en la regla
        await db.runAsync('UPDATE recurrentes SET proxima_fecha = ? WHERE id = ?', [
          fechaIteracion,
          regla.id,
        ]);
      }
    });

    return {
      reglasProcesadas: vencidas.length,
      movimientosGenerados,
    };
  },
};
