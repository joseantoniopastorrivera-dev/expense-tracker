import { closeDatabase } from '../../db/database';
import { categoriasService, etiquetasService } from '../catalogosService';
import { movimientosService } from '../movimientosService';

afterEach(closeDatabase);

it.failing('R-014: refuses to delete a category in use', async () => {
  const [categoria] = await categoriasService.listar('gasto');
  await movimientosService.crear({
    tipo: 'gasto',
    importe: 10,
    fecha: '2026-06-10',
    hora: null,
    estado: 'pagado',
    cuenta_id: 1,
    cuenta_destino_id: null,
    categoria_id: categoria.id,
    lugar_id: null,
    nota: null,
    recurrente_id: null,
  });

  await expect(categoriasService.eliminar(categoria.id)).rejects.toThrow();
});

it.failing('R-021: reuses a tag with an uppercase accented letter', async () => {
  const creada = await etiquetasService.obtenerOCrear('ÁREA');

  expect(await etiquetasService.obtenerOCrear('área')).toEqual(creada);
});
