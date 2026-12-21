// Runs the real SQL on Node's built-in SQLite. Every database is new and lives in memory.
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

class FakeDatabase {
  private readonly db = new DatabaseSync(':memory:');

  async execAsync(sql: string): Promise<void> {
    this.db.exec(sql);
  }

  async runAsync(sql: string, params: SQLInputValue[] = []) {
    const { changes, lastInsertRowid } = this.db.prepare(sql).run(...params);
    return { changes: Number(changes), lastInsertRowId: Number(lastInsertRowid) };
  }

  async getAllAsync<T>(sql: string, params: SQLInputValue[] = []): Promise<T[]> {
    return this.db.prepare(sql).all(...params).map((row) => ({ ...row })) as T[];
  }

  async getFirstAsync<T>(sql: string, params: SQLInputValue[] = []): Promise<T | null> {
    return (await this.getAllAsync<T>(sql, params))[0] ?? null;
  }

  // Same steps as expo-sqlite 15, so overlapping transactions fail here as on a phone.
  async withTransactionAsync(task: () => Promise<void>): Promise<void> {
    try {
      await this.execAsync('BEGIN');
      await task();
      await this.execAsync('COMMIT');
    } catch (error) {
      await this.execAsync('ROLLBACK');
      throw error;
    }
  }

  async closeAsync(): Promise<void> {
    this.db.close();
  }
}

export async function openDatabaseAsync(): Promise<FakeDatabase> {
  return new FakeDatabase();
}
