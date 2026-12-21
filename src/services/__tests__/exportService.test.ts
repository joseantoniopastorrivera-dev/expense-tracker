import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { closeDatabase } from '../../db/database';
import { exportService } from '../exportService';
import { movimientosService } from '../movimientosService';

jest.mock('expo-sharing', () => ({
  isAvailableAsync: async () => true,
  shareAsync: jest.fn(async () => undefined),
}));
// Writes the exported files to a real temporary folder. The space in its name checks that
// SQLite gets a decoded path and not the URI.
jest.mock('expo-file-system', () => {
  const fs = jest.requireActual<typeof import('node:fs')>('node:fs');
  const { tmpdir } = jest.requireActual<typeof import('node:os')>('node:os');
  const url = jest.requireActual<typeof import('node:url')>('node:url');
  const carpeta = `${tmpdir()}/expense tracker ${process.pid}/`;

  return {
    cacheDirectory: url.pathToFileURL(carpeta).href,
    EncodingType: { UTF8: 'utf8' },
    deleteAsync: async (uri: string) =>
      fs.rmSync(url.fileURLToPath(uri), { recursive: true, force: true }),
    makeDirectoryAsync: async (uri: string) =>
      fs.mkdirSync(url.fileURLToPath(uri), { recursive: true }),
    writeAsStringAsync: jest.fn(async () => undefined),
  };
});

const ultimoCSV = () => jest.mocked(FileSystem.writeAsStringAsync).mock.lastCall?.[1] ?? '';

beforeEach(async () => {
  await movimientosService.crear({
    tipo: 'gasto',
    importe: 1250,
    fecha: '2026-06-10',
    hora: null,
    estado: 'pagado',
    cuenta_id: 1,
    cuenta_destino_id: null,
    categoria_id: null,
    lugar_id: null,
    nota: 'Pan, "integral"',
    recurrente_id: null,
  });
});
afterEach(async () => {
  jest.useRealTimers();
  await closeDatabase();
  await FileSystem.deleteAsync(FileSystem.cacheDirectory ?? '');
});

it('writes one escaped CSV row per transaction', async () => {
  expect(await exportService.exportarCSV({ rango: 'historico' })).toEqual({ totalFilas: 1 });

  const [cabecera, fila] = ultimoCSV().split('\n');
  expect(cabecera).toMatch(/^\uFEFFid,fecha,hora,tipo,estado,importe,cuenta/);
  expect(fila).toBe('1,2026-06-10,,gasto,pagado,12.50,Cuenta Principal,,,,,,"Pan, ""integral"""');
});

it('leaves out transactions outside the custom range', async () => {
  const { totalFilas } = await exportService.exportarCSV({
    rango: 'personalizado',
    fechaDesde: '2026-06-11',
    fechaHasta: '2026-06-30',
  });

  expect(totalFilas).toBe(0);
});

it('R-023: starts the weekly range on Monday', async () => {
  // 2026-06-10 is a Wednesday and 2026-06-15 the next Monday
  jest.useFakeTimers({ now: new Date('2026-06-14T12:00:00') });
  expect(await exportService.exportarCSV({ rango: 'semanal' })).toEqual({ totalFilas: 1 });

  jest.setSystemTime(new Date('2026-06-15T12:00:00'));
  expect(await exportService.exportarCSV({ rango: 'semanal' })).toEqual({ totalFilas: 0 });
});

it('R-024: exports the database as one self-contained file', async () => {
  await exportService.exportarBaseDeDatos();

  const [uri] = jest.mocked(Sharing.shareAsync).mock.lastCall ?? [''];
  const ruta = fileURLToPath(uri);
  expect(readdirSync(dirname(ruta))).toEqual([basename(ruta)]);
  // Bytes 18 and 19 of the header are 2 when the file still needs its WAL.
  expect([...readFileSync(ruta).subarray(18, 20)]).toEqual([1, 1]);

  const copia = new DatabaseSync(ruta, { readOnly: true });
  expect(copia.prepare('SELECT importe, nota FROM v_movimientos_metabase').all()).toMatchObject([
    { importe: 12.5, nota: 'Pan, "integral"' },
  ]);
  copia.close();
});

it('R-023: writes decimal commas when the separator is ";"', async () => {
  await exportService.exportarCSV({ rango: 'historico', separador: ';' });

  expect(ultimoCSV()).toContain(';12,50;');
});
