// "1234", "12,5", "12.50" or "1.234,56". A dot before exactly three digits separates
// thousands, as in Spanish; any other form with a doubtful reading is rejected.
const DECIMAL = /^(-?)(\d+)(?:[.,](\d{1,2}))?$/;
const CON_MILES = /^(-?)([1-9]\d{0,2}(?:\.\d{3})+)(?:,(\d{1,2}))?$/;

/** Converts what the user typed into integer cents, or null when it is not an amount. */
export function parseImporte(texto: string): number | null {
  const limpio = texto.trim();
  const partes = CON_MILES.exec(limpio) ?? DECIMAL.exec(limpio);
  if (!partes) return null;

  const [, signo, enteros, decimales = ''] = partes;
  // Joins the digits as text, so no floating-point multiplication takes place.
  const centimos = Number(enteros.replace(/\./g, '') + decimales.padEnd(2, '0'));
  if (!Number.isSafeInteger(centimos)) return null;
  return signo && centimos !== 0 ? -centimos : centimos;
}

/** Writes cents the way parseImporte reads them, to fill the edit form. */
export function importeEditable(centimos: number): string {
  return (centimos / 100).toFixed(2).replace('.', ',');
}
