import { importeEditable, parseImporte } from '../dinero';

it.each([
  ['12', 1200],
  ['12,5', 1250],
  ['12.50', 1250],
  ['0,29', 29],
  [' 1.234,56 ', 123456],
  ['1.234', 123400],
  ['1.234.567', 123456700],
  ['-50,25', -5025],
  ['0', 0],
])('R-008: reads "%s" as %d cents', (texto, centimos) => {
  expect(parseImporte(texto)).toBe(centimos);
});

it.each(['', 'abc', '12abc', '1,234', '1,234.56', '0.500', '12,345', '1.23.456', '1e3', '9'.repeat(20)])(
  'R-008: rejects "%s"',
  (texto) => {
    expect(parseImporte(texto)).toBeNull();
  }
);

it.each([5, 1250, 123456, -5025])('reads back the %d cents it writes', (centimos) => {
  expect(parseImporte(importeEditable(centimos))).toBe(centimos);
});
