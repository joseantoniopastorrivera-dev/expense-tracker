import { closeDatabase } from '../../db/database';
import type { Recurrente } from '../../models';
import { movimientosService } from '../movimientosService';
import { recurrentesService } from '../recurrentesService';

const regla: Omit<Recurrente, 'id'> = {
  concepto: 'Gimnasio',
  tipo: 'gasto',
  importe: 10,
  cuenta_id: 1,
  cuenta_destino_id: null,
  categoria_id: null,
  frecuencia: 'mensual',
  dia_ejecucion: 10,
  proxima_fecha: '2026-01-10',
  activa: 1,
};

const hoy = (fecha: string) => jest.useFakeTimers({ now: new Date(`${fecha}T12:00:00`) });

const fechasGeneradas = async () =>
  (await movimientosService.listar()).map((m) => m.fecha).reverse();

afterEach(async () => {
  jest.useRealTimers();
  await closeDatabase();
});

it('creates one pending transaction per due date and then stops', async () => {
  hoy('2026-03-15');
  await recurrentesService.crear(regla);

  expect(await recurrentesService.procesarVencidos()).toEqual({
    reglasProcesadas: 1,
    movimientosGenerados: 3,
  });
  expect((await recurrentesService.procesarVencidos()).movimientosGenerados).toBe(0);
  expect(await fechasGeneradas()).toEqual(['2026-01-10', '2026-02-10', '2026-03-10']);
});

it('R-011: returns to day 31 after a short month', async () => {
  hoy('2026-04-30');
  await recurrentesService.crear({ ...regla, dia_ejecucion: 31, proxima_fecha: '2026-01-31' });
  await recurrentesService.procesarVencidos();

  expect(await fechasGeneradas()).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
});

it('R-011: returns to 29 February in a leap year', async () => {
  hoy('2028-03-01');
  await recurrentesService.crear({
    ...regla,
    frecuencia: 'anual',
    dia_ejecucion: 29,
    proxima_fecha: '2024-02-29',
  });
  await recurrentesService.procesarVencidos();

  expect((await fechasGeneradas()).at(-1)).toBe('2028-02-29');
});

it('R-012: skips the paused period when a rule resumes', async () => {
  hoy('2026-06-15');
  const id = await recurrentesService.crear({ ...regla, activa: 0 });
  await recurrentesService.alternarActiva(id);

  expect((await recurrentesService.procesarVencidos()).movimientosGenerados).toBe(0);
  expect((await recurrentesService.listar())[0].proxima_fecha).toBe('2026-07-10');
});

it('R-020: moves money to the target account of a recurring transfer', async () => {
  hoy('2026-01-10');
  await recurrentesService.crear({ ...regla, tipo: 'transferencia', cuenta_destino_id: 2 });
  await recurrentesService.procesarVencidos('pagado');

  const saldos = await movimientosService.obtenerSaldosCuentas();
  expect(saldos.map((s) => s.saldo_actual)).toEqual([-10, 10, 0]);
});

it('creates each transaction once when two runs overlap', async () => {
  hoy('2026-01-15');
  await recurrentesService.crear(regla);
  await Promise.all([recurrentesService.procesarVencidos(), recurrentesService.procesarVencidos()]);

  expect(await fechasGeneradas()).toEqual(['2026-01-10']);
});

it('R-016: rejects a rule whose date has the wrong format', async () => {
  await expect(
    recurrentesService.crear({ ...regla, proxima_fecha: '10/06/2026' })
  ).rejects.toThrow();
});
