import *as FileSystem from 'expo-file-system';
import* as Sharing from 'expo-sharing';
import { getDatabase, DB_NAME } from '../db/database'; // Asegúrate de exportar DB_NAME (ej. 'gastos.db') en database.ts

export type RangoExportacionCSV = 'semanal' | 'mensual' | 'historico' | 'personalizado';

export interface OpcionesExportacionCSV {
  rango: RangoExportacionCSV;
  fechaDesde?: string; // Requerido si rango === 'personalizado' (YYYY-MM-DD)
  fechaHasta?: string; // Requerido si rango === 'personalizado' (YYYY-MM-DD)
  separador?: ',' | ';'; // ',' estándar para Metabase/Python, ';' cómodo para Excel en español
}

interface FilaCSV {
  id: number;
  fecha: string;
  hora: string | null;
  tipo: string;
  estado: string;
  importe: number;
  cuenta: string;
  cuenta_destino: string | null;
  categoria_padre: string | null;
  categoria: string | null;
  lugar: string | null;
  etiquetas: string | null;
  nota: string | null;
}

// ============================================================================
// HELPERS DE FECHA Y FORMATEO CSV
// ============================================================================

function formatearFechaLocal(fecha: Date): string {
  const y = fecha.getFullYear();
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function calcularRangoFechas(opciones: OpcionesExportacionCSV): {
  desde?: string;
  hasta?: string;
  sufijoArchivo: string;
} {
  const hoy = new Date();
  const hoyStr = formatearFechaLocal(hoy);

  switch (opciones.rango) {
    case 'semanal': {
      // Últimos 7 días (incluyendo hoy)
      const hace7Dias = new Date(hoy);
      hace7Dias.setDate(hoy.getDate() - 6);
      const desde = formatearFechaLocal(hace7Dias);
      return { desde, hasta: hoyStr, sufijoArchivo: `semanal_${desde}_a_${hoyStr}` };
    }
    case 'mensual': {
      // Mes natural actual (del día 1 hasta hoy)
      const primerDiaMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
      const desde = formatearFechaLocal(primerDiaMes);
      return { desde, hasta: hoyStr, sufijoArchivo: `mensual_${hoyStr.slice(0, 7)}` };
    }
    case 'personalizado': {
      const desde = opciones.fechaDesde;
      const hasta = opciones.fechaHasta;
      const sufijo = `${desde || 'inicio'}_a_${hasta || hoyStr}`;
      return { desde, hasta, sufijoArchivo: sufijo };
    }
    case 'historico':
    default:
      return { sufijoArchivo: `historico_${hoyStr}` };
  }
}

/**

- Escapa valores de celda según RFC 4180 para evitar roturas de columnas.
 */
function escaparCeldaCSV(valor: string | number | null | undefined, separador: string): string {
  if (valor === null || valor === undefined) return '';
  const str = String(valor);
  const requiereComillas =
    str.includes(separador) || str.includes('"') || str.includes('\n') || str.includes('\r');

  if (requiereComillas) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// ============================================================================
// SERVICIO DE EXPORTACIÓN
// ============================================================================

export const exportService = {
  /**

- Exporta el archivo SQLite (.db) completo listo para importar en Metabase.
- Fuerza un WAL checkpoint previo para garantizar que todos los datos recientes
- estén consolidados dentro del archivo principal.
   */
  async exportarBaseDeDatos(nombreDb: string = DB_NAME || 'gastos.db'): Promise<void> {
    const disponible = await Sharing.isAvailableAsync();
    if (!disponible) {
      throw new Error('La función de compartir archivos no está disponible en este dispositivo.');
    }

    const db = await getDatabase();

    // Consolidar transacciones pendientes del journal WAL en el archivo .db principal
    await db.execAsync('PRAGMA wal_checkpoint(FULL);');

    const rutaOrigen = `${FileSystem.documentDirectory}SQLite/${nombreDb}`;
    const infoOrigen = await FileSystem.getInfoAsync(rutaOrigen);

    if (!infoOrigen.exists) {
      throw new Error(`No se encontró el archivo de base de datos en: ${rutaOrigen}`);
    }

    const fechaHoy = formatearFechaLocal(new Date());
    const nombreExportacion = `gastos_metabase_${fechaHoy}.db`;
    const rutaDestino = `${FileSystem.cacheDirectory}${nombreExportacion}`;

    // Limpiar copia previa en caché si existe
    const infoDestino = await FileSystem.getInfoAsync(rutaDestino);
    if (infoDestino.exists) {
      await FileSystem.deleteAsync(rutaDestino, { idempotent: true });
    }

    await FileSystem.copyAsync({
      from: rutaOrigen,
      to: rutaDestino,
    });

    await Sharing.shareAsync(rutaDestino, {
      mimeType: 'application/x-sqlite3',
      dialogTitle: 'Exportar base de datos SQLite para Metabase',
      UTI: 'public.database', // Identificador iOS
    });
  },

  /**

- Exporta los movimientos enriquecidos (con nombres de cuenta, categoría, lugar y etiquetas)
- a un archivo .csv filtrado por rango de fechas.
   */
  async exportarCSV(opciones: OpcionesExportacionCSV): Promise<{ totalFilas: number }> {
    const disponible = await Sharing.isAvailableAsync();
    if (!disponible) {
      throw new Error('La función de compartir archivos no está disponible en este dispositivo.');
    }

    const db = await getDatabase();
    const separador = opciones.separador ?? ',';
    const { desde, hasta, sufijoArchivo } = calcularRangoFechas(opciones);

    const condiciones: string[] = [];
    const params: any[] = [];

    if (desde) {
      condiciones.push('m.fecha >= ?');
      params.push(desde);
    }
    if (hasta) {
      condiciones.push('m.fecha <= ?');
      params.push(hasta);
    }

    const whereClause = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';

    const sql = `
      SELECT
        m.id,
        m.fecha,
        m.hora,
        m.tipo,
        m.estado,
        m.importe,
        c.nombre AS cuenta,
        cd.nombre AS cuenta_destino,
        cat_padre.nombre AS categoria_padre,
        cat.nombre AS categoria,
        l.nombre AS lugar,
        GROUP_CONCAT(e.nombre, '|') AS etiquetas,
        m.nota
      FROM movimientos m
      INNER JOIN cuentas c ON m.cuenta_id = c.id
      LEFT JOIN cuentas cd ON m.cuenta_destino_id = cd.id
      LEFT JOIN categorias cat ON m.categoria_id = cat.id
      LEFT JOIN categorias cat_padre ON cat.padre_id = cat_padre.id
      LEFT JOIN lugares l ON m.lugar_id = l.id
      LEFT JOIN movimiento_etiquetas me ON m.id = me.movimiento_id
      LEFT JOIN etiquetas e ON me.etiqueta_id = e.id
      ${whereClause}
      GROUP BY m.id
      ORDER BY m.fecha DESC, COALESCE(m.hora, '00:00') DESC, m.id DESC
    `;

    const filas = await db.getAllAsync<FilaCSV>(sql, params);

    const cabeceras = [
      'id',
      'fecha',
      'hora',
      'tipo',
      'estado',
      'importe',
      'cuenta',
      'cuenta_destino',
      'categoria_padre',
      'categoria',
      'lugar',
      'etiquetas',
      'nota',
    ];

    const lineas: string[] = [cabeceras.join(separador)];

    for (const f of filas) {
      const filaFormateada = [
        escaparCeldaCSV(f.id, separador),
        escaparCeldaCSV(f.fecha, separador),
        escaparCeldaCSV(f.hora, separador),
        escaparCeldaCSV(f.tipo, separador),
        escaparCeldaCSV(f.estado, separador),
        escaparCeldaCSV((f.importe / 100).toFixed(2), separador),
        escaparCeldaCSV(f.cuenta, separador),
        escaparCeldaCSV(f.cuenta_destino, separador),
        escaparCeldaCSV(f.categoria_padre, separador),
        escaparCeldaCSV(f.categoria, separador),
        escaparCeldaCSV(f.lugar, separador),
        escaparCeldaCSV(f.etiquetas, separador),
        escaparCeldaCSV(f.nota, separador),
      ];
      lineas.push(filaFormateada.join(separador));
    }

    // \uFEFF (UTF-8 BOM) asegura que Excel reconozca tildes y caracteres especiales
    const contenidoCSV = '\uFEFF' + lineas.join('\n');
    const nombreArchivo = `movimientos_${sufijoArchivo}.csv`;
    const rutaArchivo = `${FileSystem.cacheDirectory}${nombreArchivo}`;

    await FileSystem.writeAsStringAsync(rutaArchivo, contenidoCSV, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    await Sharing.shareAsync(rutaArchivo, {
      mimeType: 'text/csv',
      dialogTitle: 'Exportar movimientos en CSV',
      UTI: 'public.comma-separated-values-text',
    });

    return { totalFilas: filas.length };
  },
};
