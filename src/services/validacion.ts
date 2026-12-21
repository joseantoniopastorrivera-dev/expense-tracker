import type { SQLiteDatabase } from 'expo-sqlite';
import type { Movimiento } from '../models';
import { esFechaValida } from '../utils/fechas';

/** Its message is written for the user, so screens can show it as is. */
export class ErrorValidacion extends Error {}

export function mensajeDeError(error: unknown, porDefecto: string): string {
  return error instanceof ErrorValidacion ? error.message : porDefecto;
}

export function validarFecha(fecha: string): void {
  if (!esFechaValida(fecha)) {
    throw new ErrorValidacion('La fecha no existe o no tiene el formato AAAA-MM-DD.');
  }
}

type Operacion = Pick<
  Movimiento,
  'tipo' | 'importe' | 'cuenta_id' | 'cuenta_destino_id' | 'categoria_id'
>;

/**
 * Rules shared by transactions and recurring rules. Returns the operation without the
 * field that its type does not use: only transfers have a target, and they have no category.
 */
export async function validarOperacion<T extends Operacion>(
  db: SQLiteDatabase,
  operacion: T
): Promise<T> {
  const { tipo, importe, cuenta_id, cuenta_destino_id, categoria_id } = operacion;

  if (!Number.isSafeInteger(importe) || importe <= 0) {
    throw new ErrorValidacion('El importe debe ser mayor que 0.');
  }

  if (tipo === 'transferencia') {
    if (!cuenta_destino_id || cuenta_destino_id === cuenta_id) {
      throw new ErrorValidacion('Elige una cuenta de destino distinta de la de origen.');
    }
    return { ...operacion, categoria_id: null };
  }

  if (categoria_id) {
    const categoria = await db.getFirstAsync<{ tipo: string }>(
      'SELECT tipo FROM categorias WHERE id = ?',
      [categoria_id]
    );
    if (categoria?.tipo !== tipo) {
      throw new ErrorValidacion(`La categoría no es de tipo ${tipo}.`);
    }
  }
  return { ...operacion, cuenta_destino_id: null };
}
