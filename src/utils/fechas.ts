import type { FrecuenciaRecurrente } from '../models';

// Every date is local time: toISOString() would return yesterday just after midnight.
export function aFechaISO(fecha: Date): string {
  const y = String(fecha.getFullYear()).padStart(4, '0');
  const m = String(fecha.getMonth() + 1).padStart(2, '0');
  const d = String(fecha.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function hoyISO(): string {
  return aFechaISO(new Date());
}

/** Filter that covers a YYYY-MM month. Dates compare as text, so day 31 fits any month. */
export function rangoMes(mes: string): { fechaDesde: string; fechaHasta: string } {
  return { fechaDesde: `${mes}-01`, fechaHasta: `${mes}-31` };
}

function partes(fecha: string): [anio: number, mes: number, dia: number] {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return [anio, mes, dia];
}

/** True only for a YYYY-MM-DD date that exists: 2026-02-31 fails. */
export function esFechaValida(fecha: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const [anio, mes, dia] = partes(fecha);
  return aFechaISO(new Date(anio, mes - 1, dia)) === fecha;
}

export function esHoraValida(hora: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(hora);
}

// Uses the last day of the month when the month is shorter than `dia`.
function fechaEnMes(anio: number, mes: number, dia: number): string {
  const ultimoDia = new Date(anio, mes, 0).getDate();
  return aFechaISO(new Date(anio, mes - 1, Math.min(dia, ultimoDia)));
}

/** Next date of a rule. Monthly and yearly rules return to `diaEjecucion` after a short month. */
export function siguienteFecha(
  fecha: string,
  frecuencia: FrecuenciaRecurrente,
  diaEjecucion: number
): string {
  const [anio, mes, dia] = partes(fecha);
  switch (frecuencia) {
    case 'diaria':
      return aFechaISO(new Date(anio, mes - 1, dia + 1));
    case 'semanal':
      return aFechaISO(new Date(anio, mes - 1, dia + 7));
    case 'mensual':
      return mes === 12
        ? fechaEnMes(anio + 1, 1, diaEjecucion)
        : fechaEnMes(anio, mes + 1, diaEjecucion);
    case 'anual':
      return fechaEnMes(anio + 1, mes, diaEjecucion);
  }
}

/** First date from `desde` onwards that falls on that day of the month. */
export function proximoDiaDelMes(dia: number, desde: string): string {
  const [anio, mes] = partes(desde);
  const esteMes = fechaEnMes(anio, mes, dia);
  return esteMes >= desde ? esteMes : siguienteFecha(esteMes, 'mensual', dia);
}
