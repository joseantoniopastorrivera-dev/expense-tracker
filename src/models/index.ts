export type TipoCuenta = 'efectivo' | 'banco' | 'tarjeta' | 'ahorro' | 'otro';
export type TipoCategoria = 'gasto' | 'ingreso';
export type TipoMovimiento = 'gasto' | 'ingreso' | 'transferencia';
export type EstadoMovimiento = 'pagado' | 'pendiente';
export type FrecuenciaRecurrente = 'diaria' | 'semanal' | 'mensual' | 'anual';

export interface Cuenta {
  id: number;
  nombre: string;
  tipo: TipoCuenta;
  saldo_inicial: number; // Céntimos enteros
  activa: number; // 1 = true, 0 = false (SQLite boolean)
}

export interface Categoria {
  id: number;
  nombre: string;
  padre_id: number | null;
  tipo: TipoCategoria;
  icono: string | null;
  color: string | null;
}

export interface Lugar {
  id: number;
  nombre: string;
  categoria_id: number | null;
  es_favorito: number; // 1 = true, 0 = false
  notas: string | null;
}

export interface Recurrente {
  id: number;
  concepto: string;
  tipo: TipoMovimiento;
  importe: number; // Céntimos enteros
  cuenta_id: number;
  cuenta_destino_id: number | null; // Solo para tipo === 'transferencia'
  categoria_id: number | null;
  frecuencia: FrecuenciaRecurrente;
  dia_ejecucion: number; // 1-31: día al que vuelven las reglas mensuales y anuales
  proxima_fecha: string; // YYYY-MM-DD
  activa: number; // 1 = true, 0 = false
}

export interface Movimiento {
  id: number;
  tipo: TipoMovimiento;
  importe: number; // Céntimos enteros
  fecha: string; // YYYY-MM-DD
  hora: string | null; // HH:MM
  estado: EstadoMovimiento;
  cuenta_id: number;
  cuenta_destino_id: number | null; // Solo para tipo === 'transferencia'
  categoria_id: number | null;
  lugar_id: number | null;
  nota: string | null;
  recurrente_id: number | null;
}

export interface Etiqueta {
  id: number;
  nombre: string;
}

export interface MovimientoEtiqueta {
  movimiento_id: number;
  etiqueta_id: number;
}

// Interfaz auxiliar para lecturas enriquecidas en UI o exportación CSV
export interface MovimientoDetalle extends Movimiento {
  cuenta_nombre: string;
  cuenta_destino_nombre: string | null;
  categoria_nombre: string | null;
  categoria_padre_nombre: string | null;
  lugar_nombre: string | null;
  lugar_favorito: number | null;
  etiquetas: string | null; // Concatenadas por coma
}
