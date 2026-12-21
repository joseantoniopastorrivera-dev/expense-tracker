import * as SQLite from 'expo-sqlite';

import { closeDatabase, getDatabase } from '../database';
import { SCHEMA_VERSION } from '../schema';

const insertar = async (campos: string, valores: string) =>
  (await getDatabase()).execAsync(
    `INSERT INTO movimientos (${campos}, fecha, cuenta_id) VALUES (${valores}, '2026-06-10', 1)`
  );

afterEach(async () => {
  jest.restoreAllMocks();
  await closeDatabase();
});

it('R-003, R-015: creates the versioned schema with one set of initial data', async () => {
  const db = await getDatabase();

  expect(await db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: SCHEMA_VERSION });
  expect(await db.getFirstAsync('PRAGMA foreign_keys')).toEqual({ foreign_keys: 1 });
  expect(await db.getFirstAsync('SELECT COUNT(*) AS n FROM cuentas')).toEqual({ n: 3 });
  expect(await db.getFirstAsync('SELECT COUNT(*) AS n FROM etiquetas')).toEqual({ n: 4 });
});

it('R-015: keeps the data of a database that is already up to date', async () => {
  const db = await getDatabase();
  await db.execAsync('DELETE FROM cuentas');
  jest.spyOn(db, 'closeAsync').mockResolvedValueOnce();
  await closeDatabase();
  jest.spyOn(SQLite, 'openDatabaseAsync').mockResolvedValueOnce(db);

  expect(await (await getDatabase()).getAllAsync('SELECT * FROM cuentas')).toEqual([]);
});

it('R-015: refuses a database with an unknown schema version, then recovers', async () => {
  const db = await SQLite.openDatabaseAsync('');
  await db.execAsync('PRAGMA user_version = 99');
  jest.spyOn(SQLite, 'openDatabaseAsync').mockResolvedValueOnce(db);

  await expect(getDatabase()).rejects.toThrow('99');
  await expect(getDatabase()).resolves.toBeDefined();
});

it('R-018: gives Metabase euros, main categories and paid totals', async () => {
  const db = await getDatabase();
  const cat = await db.getFirstAsync<{ id: number; nombre: string }>(
    'SELECT id, nombre FROM categorias WHERE padre_id IS NULL'
  );
  await insertar('tipo, importe, categoria_id', `'gasto', 1234, ${cat?.id}`);
  await insertar('tipo, importe, estado', "'gasto', 500, 'pendiente'");
  await insertar('tipo, importe, cuenta_destino_id', "'transferencia', 1000, 2");

  expect(
    await db.getAllAsync(
      'SELECT importe, impacto_neto, categoria_principal FROM v_movimientos_metabase ORDER BY id'
    )
  ).toEqual([
    { importe: 12.34, impacto_neto: -12.34, categoria_principal: cat?.nombre },
    { importe: 5, impacto_neto: 0, categoria_principal: null },
    { importe: 10, impacto_neto: 0, categoria_principal: null },
  ]);
  expect(
    await db.getAllAsync('SELECT saldo_actual, saldo_proyectado FROM v_saldos_metabase')
  ).toEqual([
    { saldo_actual: -22.34, saldo_proyectado: -27.34 },
    { saldo_actual: 10, saldo_proyectado: 10 },
    { saldo_actual: 0, saldo_proyectado: 0 },
  ]);
});
