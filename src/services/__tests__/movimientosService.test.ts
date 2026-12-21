import { closeDatabase, getDatabase } from '../../db/database';
import {
  categoriasService,
  cuentasService,
  etiquetasService,
  lugaresService,
} from '../catalogosService';
import { movimientosService, type MovimientoInput } from '../movimientosService';

const [BANCO, EFECTIVO] = [1, 2];

const gasto: MovimientoInput = {
  tipo: 'gasto',
  importe: 10,
  fecha: '2026-06-10',
  hora: null,
  estado: 'pagado',
  cuenta_id: BANCO,
  cuenta_destino_id: null,
  categoria_id: null,
  lugar_id: null,
  nota: null,
  recurrente_id: null,
};

const saldo = async (cuentaId: number) =>
  (await movimientosService.obtenerSaldosCuentas()).find((s) => s.cuenta_id === cuentaId);

afterEach(closeDatabase);

describe('balances', () => {
  it('adds paid income, expenses and transfers', async () => {
    await movimientosService.crear({ ...gasto, tipo: 'ingreso', importe: 100 });
    await movimientosService.crear({ ...gasto, importe: 30 });
    await movimientosService.crear({
      ...gasto,
      tipo: 'transferencia',
      importe: 20,
      cuenta_destino_id: EFECTIVO,
    });

    expect((await saldo(BANCO))?.saldo_actual).toBe(50);
    expect((await saldo(EFECTIVO))?.saldo_actual).toBe(20);
  });

  it('keeps pending transactions out of the current balance', async () => {
    const id = await movimientosService.crear({ ...gasto, estado: 'pendiente' });
    expect(await saldo(BANCO)).toMatchObject({ saldo_actual: 0, saldo_proyectado: -10 });

    await movimientosService.cambiarEstado(id, 'pagado');
    expect(await saldo(BANCO)).toMatchObject({ saldo_actual: -10, total_pendiente: 0 });
  });

  it('R-013: keeps the money of a deactivated account in the total', async () => {
    await movimientosService.crear({ ...gasto, tipo: 'ingreso', importe: 100 });
    await cuentasService.desactivar(BANCO);

    const saldos = await movimientosService.obtenerSaldosCuentas();
    expect(saldos.reduce((total, s) => total + s.saldo_actual, 0)).toBe(100);
  });
});

describe('totals', () => {
  it('R-004: rejects an amount that is not in whole cents', async () => {
    await expect(movimientosService.crear({ ...gasto, importe: 0.1 })).rejects.toThrow();
  });

  it('R-019: leaves pending transactions out', async () => {
    await movimientosService.crear({ ...gasto, importe: 7 });
    await movimientosService.crear({ ...gasto, estado: 'pendiente' });

    expect(await movimientosService.obtenerResumenFiltrado()).toEqual({
      totalRegistros: 2,
      totalGastos: 7,
      totalIngresos: 0,
      balanceNeto: -7,
      registrosPendientes: 1,
      gastosPendientes: 10,
      ingresosPendientes: 0,
    });
  });
});

describe('writes', () => {
  it('saves nothing when a tag does not exist', async () => {
    await expect(movimientosService.crear({ ...gasto, etiquetaIds: [999] })).rejects.toThrow();
    expect(await movimientosService.listar()).toEqual([]);
  });

  it('replaces the tags on update', async () => {
    const a = await etiquetasService.obtenerOCrear('viaje');
    const b = await etiquetasService.obtenerOCrear('trabajo');
    const id = await movimientosService.crear({ ...gasto, etiquetaIds: [a.id] });
    await movimientosService.actualizar(id, { etiquetaIds: [b.id] });

    expect((await movimientosService.listar())[0].etiquetas).toEqual([b]);
  });

  it('refuses to delete an account that has transactions', async () => {
    await movimientosService.crear(gasto);
    const db = await getDatabase();

    await expect(db.runAsync('DELETE FROM cuentas WHERE id = ?', [BANCO])).rejects.toThrow();
  });

  it('R-010: saves two simultaneous transactions', async () => {
    await getDatabase();
    await Promise.allSettled([movimientosService.crear(gasto), movimientosService.crear(gasto)]);

    expect(await movimientosService.listar()).toHaveLength(2);
  });

  it('R-010: a failed write does not cancel the ones around it', async () => {
    const resultados = await Promise.allSettled([
      movimientosService.crear(gasto),
      movimientosService.crear({ ...gasto, etiquetaIds: [999] }),
      lugaresService.crear({ nombre: 'Bar', categoria_id: null, es_favorito: 0, notas: null }),
    ]);

    expect(resultados.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
    expect(await movimientosService.listar()).toHaveLength(1);
    expect(await lugaresService.listar()).toHaveLength(1);
  });

  it('R-010: opens the database once for simultaneous first calls', async () => {
    const [a, b] = await Promise.all([getDatabase(), getDatabase()]);

    expect(a).toBe(b);
  });

  it('R-025: rejects an update to a transaction that does not exist', async () => {
    await expect(movimientosService.cambiarEstado(999, 'pagado')).rejects.toThrow();
  });
});

describe('validation', () => {
  it('R-009: rejects an update that leaves a transfer with no target', async () => {
    const id = await movimientosService.crear(gasto);

    await expect(movimientosService.actualizar(id, { tipo: 'transferencia' })).rejects.toThrow(
      'cuenta de destino'
    );
  });

  it('R-009: drops the category when an expense becomes a transfer', async () => {
    const [categoria] = await categoriasService.listar('gasto');
    const id = await movimientosService.crear({ ...gasto, categoria_id: categoria.id });
    await movimientosService.actualizar(id, { tipo: 'transferencia', cuenta_destino_id: EFECTIVO });

    expect(await movimientosService.obtenerPorId(id)).toMatchObject({
      cuenta_destino_id: EFECTIVO,
      categoria_id: null,
    });
  });

  it.each([
    ['R-009: a transfer with no target', { tipo: 'transferencia' }],
    ['R-009: a transfer to the same account', { tipo: 'transferencia', cuenta_destino_id: BANCO }],
    ['R-016: a date that does not exist', { fecha: '2026-02-31' }],
    ['R-016: a date that is not a date', { fecha: 'hoy' }],
    ['R-016: a time that does not exist', { hora: '99:99' }],
  ] satisfies [string, Partial<MovimientoInput>][])('rejects %s', async (_name, change) => {
    await expect(movimientosService.crear({ ...gasto, ...change })).rejects.toThrow();
  });

  it('R-016: rejects a negative amount', async () => {
    await expect(movimientosService.crear({ ...gasto, importe: -25 })).rejects.toThrow();
  });

  it('R-016: rejects an income in an expense category', async () => {
    const [categoria] = await categoriasService.listar('gasto');

    await expect(
      movimientosService.crear({ ...gasto, tipo: 'ingreso', categoria_id: categoria.id })
    ).rejects.toThrow();
  });
});

describe('search', () => {
  it.each(['cafe', 'CAFÉ'])('R-022: finds "Café" with "%s"', async (busqueda) => {
    await movimientosService.crear({ ...gasto, nota: 'Café con Ana' });

    expect(await movimientosService.listar({ busqueda })).toHaveLength(1);
  });

  it('R-022: also searches the place and the category', async () => {
    const lugar = await lugaresService.crear({
      nombre: 'La Cepa',
      categoria_id: null,
      es_favorito: 1,
      notas: null,
    });
    const categorias = await categoriasService.listar('gasto');
    const supermercado = categorias.find((c) => c.nombre === 'Supermercado');
    await movimientosService.crear({ ...gasto, lugar_id: lugar });
    await movimientosService.crear({ ...gasto, categoria_id: supermercado?.id ?? null });

    for (const busqueda of ['cepa', 'supermer', 'alimentacion']) {
      expect(await movimientosService.listar({ busqueda })).toHaveLength(1);
    }
  });

  it('R-022: treats % as plain text', async () => {
    await movimientosService.crear({ ...gasto, nota: 'Pan' });

    expect(await movimientosService.listar({ busqueda: '%' })).toEqual([]);
  });
});
