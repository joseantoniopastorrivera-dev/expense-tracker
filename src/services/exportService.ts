import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { SQLiteBindValue } from 'expo-sqlite';
import { enCola, getDatabase } from '../db/database';
import { aFechaISO, hoyISO } from '../utils/fechas';

export type RangoExportacionCSV = 'semanal' | 'mensual' | 'historico' | 'personalizado';

export interface OpcionesExportacionCSV {
  rango: RangoExportacionCSV;
  fechaDesde?: string; // Requerido si rango === 'personalizado' (YYYY-MM-DD)
  fechaHasta?: string; // Requerido si rango === 'personalizado' (YYYY-MM-DD)
  separador?: ',' | ';'; // ',' estándar para Metabase/Python, ';' cómodo para Excel en español
}

// Columns of v_movimientos_metabase, so the CSV and Metabase use the same names.
const COLUMNAS = [
  'id',
  'fecha',
  'hora',
  'tipo',
  'estado',
  'importe',
  'cuenta',
  'cuenta_destino',
  'categoria_principal',
  'categoria',
  'lugar',
  'etiquetas',
  'nota',
] as const;

type FilaCSV = Record<Exclude<(typeof COLUMNAS)[number], 'importe'>, string | number | null> & {
  importe: number;
};

const CARPETA_EXPORTACION = `${FileSystem.cacheDirectory}exportaciones/`;

// Keeps only the newest export in the cache. Deleting it right after sharing is not safe:
// on Android the other app may still be reading the file.
async function prepararArchivo(nombre: string): Promise<string> {
  await FileSystem.deleteAsync(CARPETA_EXPORTACION, { idempotent: true });
  await FileSystem.makeDirectoryAsync(CARPETA_EXPORTACION, { intermediates: true });
  return `${CARPETA_EXPORTACION}${nombre}`;
}

async function comprobarCompartir(): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('La función de compartir archivos no está disponible en este dispositivo.');
  }
}

// ============================================================================
// HELPERS DE FECHA Y FORMATEO CSV
// ============================================================================

function calcularRangoFechas(opciones: OpcionesExportacionCSV): {
  desde?: string;
  hasta?: string;
  sufijoArchivo: string;
} {
  const hoy = new Date();
  const hoyStr = hoyISO();

  switch (opciones.rango) {
    case 'semanal': {
      // Semana natural actual (del lunes hasta hoy)
      const lunes = new Date(hoy);
      lunes.setDate(hoy.getDate() - ((hoy.getDay() + 6) % 7));
      const desde = aFechaISO(lunes);
      return { desde, hasta: hoyStr, sufijoArchivo: `semanal_${desde}_a_${hoyStr}` };
    }
    case 'mensual': {
      // Mes natural actual (del día 1 hasta hoy)
      const primerDiaMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
      const desde = aFechaISO(primerDiaMes);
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

- Exporta la base de datos SQLite (.db) completa lista para abrir en Metabase.
- VACUUM INTO escribe una copia en un único archivo, sin los ficheros -wal y -shm.
   */
  async exportarBaseDeDatos(): Promise<void> {
    await comprobarCompartir();

    const uri = await prepararArchivo(`gastos_metabase_${hoyISO()}.db`);
    // SQLite needs a plain path; expo-file-system returns an encoded file:// URI.
    const ruta = decodeURIComponent(uri.replace(/^file:\/\//, ''));
    await enCola((db) => db.runAsync('VACUUM INTO ?', [ruta]));

    await Sharing.shareAsync(uri, {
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
    await comprobarCompartir();

    const db = await getDatabase();
    const separador = opciones.separador ?? ',';
    const { desde, hasta, sufijoArchivo } = calcularRangoFechas(opciones);

    const condiciones: string[] = [];
    const params: SQLiteBindValue[] = [];

    if (desde) {
      condiciones.push('fecha >= ?');
      params.push(desde);
    }
    if (hasta) {
      condiciones.push('fecha <= ?');
      params.push(hasta);
    }

    const whereClause = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';

    const filas = await db.getAllAsync<FilaCSV>(
      `SELECT ${COLUMNAS.join(', ')}
       FROM v_movimientos_metabase
       ${whereClause}
       ORDER BY fecha DESC, COALESCE(hora, '00:00') DESC, id DESC`,
      params
    );

    const lineas: string[] = [COLUMNAS.join(separador)];
    for (const fila of filas) {
      const importe = fila.importe.toFixed(2);
      const celdas = {
        ...fila,
        // Excel en español espera coma decimal, y por eso usa ';' como separador
        importe: separador === ';' ? importe.replace('.', ',') : importe,
      };
      lineas.push(COLUMNAS.map((col) => escaparCeldaCSV(celdas[col], separador)).join(separador));
    }

    // \uFEFF (UTF-8 BOM) asegura que Excel reconozca tildes y caracteres especiales
    const contenidoCSV = '\uFEFF' + lineas.join('\n');
    const rutaArchivo = await prepararArchivo(`movimientos_${sufijoArchivo}.csv`);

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
