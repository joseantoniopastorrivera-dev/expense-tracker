import { closeDatabase } from '../../db/database';
import { categoriasService, cuentasService, etiquetasService } from '../catalogosService';
import { movimientosService, type MovimientoInput } from '../movimientosService';

const gasto: MovimientoInput = {
  tipo: 'gasto',
  importe: 10,
  fecha: '2026-06-10',
  hora: null,
  estado: 'pagado',
  cuenta_id: 1,
  cuenta_destino_id: null,
  categoria_id: null,
  lugar_id: null,
  nota: null,
  recurrente_id: null,
};

afterEach(closeDatabase);

it('R-014: refuses to delete a category in use', async () => {
  const [categoria] = await categoriasService.listar('gasto');
  await movimientosService.crear({ ...gasto, categoria_id: categoria.id });

  await expect(categoriasService.eliminar(categoria.id)).rejects.toThrow('Cámbialos');
});

it('deletes a category that nothing uses', async () => {
  const id = await categoriasService.crear({
    nombre: 'Mascotas',
    padre_id: null,
    tipo: 'gasto',
    icono: null,
    color: null,
  });
  await categoriasService.eliminar(id);

  expect((await categoriasService.listar()).some((c) => c.id === id)).toBe(false);
});

it('deletes only accounts without transactions', async () => {
  await movimientosService.crear(gasto);
  await cuentasService.eliminar(3);

  await expect(cuentasService.eliminar(1)).rejects.toThrow('Desactívala');
  expect((await cuentasService.listar(false)).map((c) => c.id)).toEqual([1, 2]);
});

it('R-021: reuses a tag with an uppercase accented letter', async () => {
  const creada = await etiquetasService.obtenerOCrear('ÁREA');

  expect(await etiquetasService.obtenerOCrear('área')).toEqual(creada);
});
