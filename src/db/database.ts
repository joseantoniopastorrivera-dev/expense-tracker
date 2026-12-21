import * as SQLite from 'expo-sqlite';
import { SCHEMA_SQL, SCHEMA_VERSION } from './schema';
import { insertarDatosIniciales } from './seed';

export const DB_NAME = 'control_gastos.db';

// Holds the promise, not the database, so simultaneous first calls share one opening.
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = abrir().catch((error) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

// Permite cerrar y limpiar la referencia antes de exportar o restaurar el archivo .db
export async function closeDatabase(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    dbPromise = null;
    await db.closeAsync();
  }
}

async function abrir(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(DB_NAME);
  try {
    // SQLite ignores both settings inside a transaction, so they come first.
    await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    await prepararEsquema(db);
    return db;
  } catch (error) {
    await db.closeAsync();
    throw error;
  }
}

async function prepararEsquema(db: SQLite.SQLiteDatabase): Promise<void> {
  const fila = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = fila?.user_version ?? 0;

  if (version === SCHEMA_VERSION) return;
  if (version !== 0) {
    throw new Error(
      `La base de datos usa la versión ${version} del esquema y la app necesita la ${SCHEMA_VERSION}.`
    );
  }

  await db.withTransactionAsync(async () => {
    await db.execAsync(SCHEMA_SQL);
    await insertarDatosIniciales(db);
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}
