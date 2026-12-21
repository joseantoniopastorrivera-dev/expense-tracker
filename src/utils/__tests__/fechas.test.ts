import { esFechaValida, esHoraValida, proximoDiaDelMes, siguienteFecha } from '../fechas';

it.each([
  ['2028-02-29', true],
  ['2026-02-29', false],
  ['2026-02-31', false],
  ['2026-13-01', false],
  ['10/06/2026', false],
  ['', false],
])('R-016: date "%s" is valid: %s', (fecha, valida) => {
  expect(esFechaValida(fecha)).toBe(valida);
});

it.each([
  ['00:00', true],
  ['23:59', true],
  ['24:00', false],
  ['9:30', false],
])('R-016: time "%s" is valid: %s', (hora, valida) => {
  expect(esHoraValida(hora)).toBe(valida);
});

it.each([
  ['2026-12-31', 'diaria', 31, '2027-01-01'],
  ['2026-12-28', 'semanal', 28, '2027-01-04'],
  ['2026-12-31', 'mensual', 31, '2027-01-31'],
  ['2026-02-28', 'mensual', 31, '2026-03-31'],
  ['2027-02-28', 'anual', 29, '2028-02-29'],
] as const)('R-011: %s, %s, day %d moves to %s', (fecha, frecuencia, dia, esperada) => {
  expect(siguienteFecha(fecha, frecuencia, dia)).toBe(esperada);
});

it.each([
  [15, '2026-06-15', '2026-06-15'],
  [10, '2026-06-15', '2026-07-10'],
  [31, '2026-02-10', '2026-02-28'],
  [5, '2026-12-10', '2027-01-05'],
])('finds day %d from %s on %s', (dia, desde, esperada) => {
  expect(proximoDiaDelMes(dia, desde)).toBe(esperada);
});
