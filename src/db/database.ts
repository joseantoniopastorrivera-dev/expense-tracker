import * as SQLite from 'expo-sqlite';
import { SCHEMA_SQL } from './schema';

export const DB_NAME = 'control_gastos.db';

let dbInstance: SQLite.SQLiteDatabase | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) {
    return dbInstance;
  }

  const db = await SQLite.openDatabaseAsync(DB_NAME);
  await db.execAsync(SCHEMA_SQL);
  await seedInitialData(db);

  dbInstance = db;
  return db;
}

// Permite cerrar y limpiar la referencia antes de exportar o restaurar el archivo .db
export async function closeDatabase(): Promise<void> {
  if (dbInstance) {
    await dbInstance.closeAsync();
    dbInstance = null;
  }
}

async function seedInitialData(db: SQLite.SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ total: number }>(
    'SELECT COUNT(*) as total FROM cuentas'
  );

  if (row && row.total > 0) {
    return;
  }

  await db.withTransactionAsync(async () => {
    // 1. Cuentas por defecto
    await db.execAsync(`
INSERT INTO cuentas (nombre, tipo, saldo_inicial, activa) VALUES
        ('Cuenta Principal', 'banco', 0, 1),
        ('Efectivo', 'efectivo', 0, 1),
        ('Tarjeta Crédito', 'tarjeta', 0, 1);
    `);

    // 2. Categorías principales de Gasto
    await db.execAsync(`
      INSERT INTO categorias (nombre, padre_id, tipo, icono, color) VALUES
        ('Alimentación', NULL, 'gasto', 'cart', '#2E7D32'),
        ('Ocio y Hostelería', NULL, 'gasto', 'wine', '#C0392B'),
        ('Transporte', NULL, 'gasto', 'car', '#1565C0'),
        ('Hogar y Suministros', NULL, 'gasto', 'home', '#6A1B9A'),
        ('Salud y Deporte', NULL, 'gasto', 'fitness', '#00838F'),
        ('Suscripciones y Tech', NULL, 'gasto', 'laptop', '#37474F'),
        ('Otros Gastos', NULL, 'gasto', 'pricetag', '#757575');
    `);

    // 3. Subcategorías frecuentes (enlazadas por nombre a su padre)
    await db.execAsync(`
      INSERT INTO categorias (nombre, padre_id, tipo, icono, color)
      SELECT 'Supermercado', id, 'gasto', 'basket', '#2E7D32' FROM categorias WHERE nombre = 'Alimentación';

      INSERT INTO categorias (nombre, padre_id, tipo, icono, color)
      SELECT 'Bares y Vinotecas', id, 'gasto', 'wine', '#C0392B' FROM categorias WHERE nombre = 'Ocio y Hostelería';

      INSERT INTO categorias (nombre, padre_id, tipo, icono, color)
      SELECT 'Restaurantes', id, 'gasto', 'restaurant', '#C0392B' FROM categorias WHERE nombre = 'Ocio y Hostelería';

      INSERT INTO categorias (nombre, padre_id, tipo, icono, color)
      SELECT 'Gasolina', id, 'gasto', 'speedometer', '#1565C0' FROM categorias WHERE nombre = 'Transporte';
    `);

    // 4. Categorías de Ingreso
    await db.execAsync(`
      INSERT INTO categorias (nombre, padre_id, tipo, icono, color) VALUES
        ('Nómina', NULL, 'ingreso', 'cash', '#50C878'),
        ('Otros Ingresos', NULL, 'ingreso', 'add-circle', '#26A69A');
    `);
  });
}
