import type { SQLiteBindValue } from 'expo-sqlite';
import { enTransaccion, escribir, getDatabase } from '../db/database';
import { Cuenta, Categoria, Lugar, Etiqueta } from '../models';
import { ErrorValidacion } from './validacion';

// ============================================================================
// 1. CUENTAS
// ============================================================================

export const cuentasService = {
  async listar(soloActivas: boolean = true): Promise<Cuenta[]> {
    const db = await getDatabase();
    const query = soloActivas
      ? 'SELECT *FROM cuentas WHERE activa = 1 ORDER BY id ASC'
      : 'SELECT* FROM cuentas ORDER BY activa DESC, id ASC';
    return await db.getAllAsync<Cuenta>(query);
  },

  async obtenerPorId(id: number): Promise<Cuenta | null> {
    const db = await getDatabase();
    return await db.getFirstAsync<Cuenta>('SELECT * FROM cuentas WHERE id = ?', [id]);
  },

  async crear(data: Omit<Cuenta, 'id'>): Promise<number> {
    const result = await escribir(
      'INSERT INTO cuentas (nombre, tipo, saldo_inicial, activa) VALUES (?, ?, ?, ?)',
      [data.nombre.trim(), data.tipo, data.saldo_inicial ?? 0, data.activa ?? 1]
    );
    return result.lastInsertRowId;
  },

  async actualizar(id: number, data: Partial<Omit<Cuenta, 'id'>>): Promise<void> {
    const campos: string[] = [];
    const valores: SQLiteBindValue[] = [];

    if (data.nombre !== undefined) {
      campos.push('nombre = ?');
      valores.push(data.nombre.trim());
    }
    if (data.tipo !== undefined) {
      campos.push('tipo = ?');
      valores.push(data.tipo);
    }
    if (data.saldo_inicial !== undefined) {
      campos.push('saldo_inicial = ?');
      valores.push(data.saldo_inicial);
    }
    if (data.activa !== undefined) {
      campos.push('activa = ?');
      valores.push(data.activa);
    }

    if (campos.length === 0) return;
    valores.push(id);

    await escribir(`UPDATE cuentas SET ${campos.join(', ')} WHERE id = ?`, valores);
  },

  // Borrado lógico recomendado para no romper el historial de movimientos
  async desactivar(id: number): Promise<void> {
    await escribir('UPDATE cuentas SET activa = 0 WHERE id = ?', [id]);
  },

  async eliminar(id: number): Promise<void> {
    await enTransaccion(async (db) => {
      const uso = await db.getFirstAsync(
        `SELECT 1 FROM movimientos WHERE cuenta_id = ? OR cuenta_destino_id = ?
         UNION ALL
         SELECT 1 FROM recurrentes WHERE cuenta_id = ? OR cuenta_destino_id = ?`,
        [id, id, id, id]
      );
      if (uso) {
        throw new ErrorValidacion(
          'La cuenta tiene movimientos o recurrentes. Desactívala para ocultarla sin perder el historial.'
        );
      }
      await db.runAsync('DELETE FROM cuentas WHERE id = ?', [id]);
    });
  },
};

// ============================================================================
// 2. CATEGORÍAS (Soporta jerarquía padre -> subcategoría)
// ============================================================================

export const categoriasService = {
  async listar(tipo?: 'gasto' | 'ingreso'): Promise<Categoria[]> {
    const db = await getDatabase();
    if (tipo) {
      return await db.getAllAsync<Categoria>(
        'SELECT *FROM categorias WHERE tipo = ? ORDER BY COALESCE(padre_id, id), padre_id IS NOT NULL, nombre ASC',
        [tipo]
      );
    }
    return await db.getAllAsync<Categoria>(
      'SELECT* FROM categorias ORDER BY tipo, COALESCE(padre_id, id), padre_id IS NOT NULL, nombre ASC'
    );
  },

  async listarPrincipales(tipo?: 'gasto' | 'ingreso'): Promise<Categoria[]> {
    const db = await getDatabase();
    if (tipo) {
      return await db.getAllAsync<Categoria>(
        'SELECT *FROM categorias WHERE padre_id IS NULL AND tipo = ? ORDER BY nombre ASC',
        [tipo]
      );
    }
    return await db.getAllAsync<Categoria>(
      'SELECT* FROM categorias WHERE padre_id IS NULL ORDER BY tipo, nombre ASC'
    );
  },

  async listarSubcategorias(padreId: number): Promise<Categoria[]> {
    const db = await getDatabase();
    return await db.getAllAsync<Categoria>(
      'SELECT * FROM categorias WHERE padre_id = ? ORDER BY nombre ASC',
      [padreId]
    );
  },

  async crear(data: Omit<Categoria, 'id'>): Promise<number> {
    const result = await escribir(
      'INSERT INTO categorias (nombre, padre_id, tipo, icono, color) VALUES (?, ?, ?, ?, ?)',
      [data.nombre.trim(), data.padre_id ?? null, data.tipo, data.icono, data.color]
    );
    return result.lastInsertRowId;
  },

  async actualizar(id: number, data: Partial<Omit<Categoria, 'id'>>): Promise<void> {
    const campos: string[] = [];
    const valores: SQLiteBindValue[] = [];

    if (data.nombre !== undefined) {
      campos.push('nombre = ?');
      valores.push(data.nombre.trim());
    }
    if (data.padre_id !== undefined) {
      campos.push('padre_id = ?');
      valores.push(data.padre_id);
    }
    if (data.tipo !== undefined) {
      campos.push('tipo = ?');
      valores.push(data.tipo);
    }
    if (data.icono !== undefined) {
      campos.push('icono = ?');
      valores.push(data.icono);
    }
    if (data.color !== undefined) {
      campos.push('color = ?');
      valores.push(data.color);
    }

    if (campos.length === 0) return;
    valores.push(id);

    await escribir(`UPDATE categorias SET ${campos.join(', ')} WHERE id = ?`, valores);
  },

  async eliminar(id: number): Promise<void> {
    await enTransaccion(async (db) => {
      const uso = await db.getFirstAsync(
        `SELECT 1 FROM movimientos WHERE categoria_id = ?
         UNION ALL SELECT 1 FROM recurrentes WHERE categoria_id = ?
         UNION ALL SELECT 1 FROM categorias WHERE padre_id = ?`,
        [id, id, id]
      );
      if (uso) {
        throw new ErrorValidacion(
          'La categoría tiene movimientos, recurrentes o subcategorías. Cámbialos de categoría antes de eliminarla.'
        );
      }
      await db.runAsync('DELETE FROM categorias WHERE id = ?', [id]);
    });
  },
};

// ============================================================================
// 3. LUGARES / SITIOS DE CONFIANZA (Favoritos siempre arriba)
// ============================================================================

export const lugaresService = {
  async listar(filtros?: { categoriaId?: number; busqueda?: string }): Promise<Lugar[]> {
    const db = await getDatabase();
    const condiciones: string[] = [];
    const valores: SQLiteBindValue[] = [];

    if (filtros?.categoriaId) {
      condiciones.push('categoria_id = ?');
      valores.push(filtros.categoriaId);
    }

    if (filtros?.busqueda && filtros.busqueda.trim() !== '') {
      condiciones.push('(nombre LIKE ? OR notas LIKE ?)');
      const term = `%${filtros.busqueda.trim()}%`;
      valores.push(term, term);
    }

    const where = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
    const query = `SELECT * FROM lugares ${where} ORDER BY es_favorito DESC, nombre ASC`;

    return await db.getAllAsync<Lugar>(query, valores);
  },

  async crear(data: Omit<Lugar, 'id'>): Promise<number> {
    const result = await escribir(
      'INSERT INTO lugares (nombre, categoria_id, es_favorito, notas) VALUES (?, ?, ?, ?)',
      [data.nombre.trim(), data.categoria_id ?? null, data.es_favorito ? 1 : 0, data.notas ?? null]
    );
    return result.lastInsertRowId;
  },

  async actualizar(id: number, data: Partial<Omit<Lugar, 'id'>>): Promise<void> {
    const campos: string[] = [];
    const valores: SQLiteBindValue[] = [];

    if (data.nombre !== undefined) {
      campos.push('nombre = ?');
      valores.push(data.nombre.trim());
    }
    if (data.categoria_id !== undefined) {
      campos.push('categoria_id = ?');
      valores.push(data.categoria_id);
    }
    if (data.es_favorito !== undefined) {
      campos.push('es_favorito = ?');
      valores.push(data.es_favorito ? 1 : 0);
    }
    if (data.notas !== undefined) {
      campos.push('notas = ?');
      valores.push(data.notas);
    }

    if (campos.length === 0) return;
    valores.push(id);

    await escribir(`UPDATE lugares SET ${campos.join(', ')} WHERE id = ?`, valores);
  },

  async alternarFavorito(id: number): Promise<void> {
    await escribir(
      'UPDATE lugares SET es_favorito = CASE WHEN es_favorito = 1 THEN 0 ELSE 1 END WHERE id = ?',
      [id]
    );
  },

  async eliminar(id: number): Promise<void> {
    await escribir('DELETE FROM lugares WHERE id = ?', [id]);
  },
};

// ============================================================================
// 4. ETIQUETAS (Tags)
// ============================================================================

export const etiquetasService = {
  async listar(): Promise<Etiqueta[]> {
    const db = await getDatabase();
    return await db.getAllAsync<Etiqueta>('SELECT * FROM etiquetas ORDER BY nombre ASC');
  },

  /**

- Busca una etiqueta por nombre (normalizada) y si no existe la crea.
- Ideal para inputs rápidos de tags al registrar un movimiento.
   */
  async obtenerOCrear(nombre: string): Promise<Etiqueta> {
    const limpio = nombre.trim();
    if (!limpio) throw new ErrorValidacion('Escribe el nombre de la etiqueta.');

    return enTransaccion(async (db) => {
      // Compares in JavaScript because LOWER() in SQLite ignores accented letters.
      const etiquetas = await db.getAllAsync<Etiqueta>('SELECT * FROM etiquetas');
      const existente = etiquetas.find((e) => e.nombre.toLowerCase() === limpio.toLowerCase());
      if (existente) return existente;

      const result = await db.runAsync('INSERT INTO etiquetas (nombre) VALUES (?)', [limpio]);
      return { id: result.lastInsertRowId, nombre: limpio };
    });
  },

  async eliminar(id: number): Promise<void> {
    // ON DELETE CASCADE also removes it from its transactions
    await escribir('DELETE FROM etiquetas WHERE id = ?', [id]);
  },
};
