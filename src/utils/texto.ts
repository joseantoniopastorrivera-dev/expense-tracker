/** Lower case without accents, to compare what the user types: "CAFÉ" becomes "cafe". */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}
