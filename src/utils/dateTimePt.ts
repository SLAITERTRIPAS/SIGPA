export const WEEKDAYS_PT_FULL = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
] as const;

export const MONTHS_PT_FULL = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export function formatTimePt(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function formatClockSpacedPt(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh} : ${mm} : ${ss}`;
}

export function formatWeekdayPtUpper(date: Date): string {
  return WEEKDAYS_PT_FULL[date.getDay()].toUpperCase();
}

export function formatUpperDatePt(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = MONTHS_PT_FULL[date.getMonth()].toUpperCase();
  const year = date.getFullYear();
  return `${day} DE ${month} DE ${year}`;
}

export function formatFullDatePt(date: Date): string {
  const weekday = WEEKDAYS_PT_FULL[date.getDay()];
  const day = String(date.getDate()).padStart(2, '0');
  const month = MONTHS_PT_FULL[date.getMonth()];
  const year = date.getFullYear();
  return `${weekday}, ${day} de ${month} de ${year}`;
}
