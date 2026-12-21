import * as FileSystem from 'expo-file-system';

import { closeDatabase } from '../../db/database';
import { exportService } from '../exportService';
import { movimientosService } from '../movimientosService';

jest.mock('expo-sharing', () => ({
  isAvailableAsync: async () => true,
  shareAsync: async () => undefined,
}));
jest.mock('expo-file-system', () => ({
  cacheDirectory: 'file:///cache/',
  EncodingType: { UTF8: 'utf8' },
  writeAsStringAsync: jest.fn(async () => undefined),
}));

const ultimoCSV = () => jest.mocked(FileSystem.writeAsStringAsync).mock.lastCall?.[1] ?? '';

beforeEach(async () => {
  await movimientosService.crear({
    tipo: 'gasto',
    importe: 12.5,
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
afterEach(closeDatabase);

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

it.failing('R-023: writes decimal commas when the separator is ";"', async () => {
  await exportService.exportarCSV({ rango: 'historico', separador: ';' });

  expect(ultimoCSV()).toContain(';12,50;');
});
