export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function getLocalizedMonthName(month0: number, year: number, lang: 'en' | 'hi' | 'mr'): string {
  try {
    const loc = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-US';
    return new Intl.DateTimeFormat(loc, { month: 'long' }).format(new Date(year, month0, 1));
  } catch {
    return MONTH_NAMES[month0] || '';
  }
}

export function parseIsoDate(iso?: string): { year: number; month: number; day: number } {
  if (iso && /^(\d{4})-(\d{2})-(\d{2})$/.test(iso.trim())) {
    const [y, m, d] = iso.trim().split('-').map(Number);
    if (y >= 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return { year: y, month: m - 1, day: d };
    }
  }
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth(), day: now.getDate() };
}

export function toIsoDate(year: number, month0: number, day: number): string {
  return `${year}-${String(month0 + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseTime24(hhmm?: string): { hour24: number; minute: number } {
  if (hhmm && /^(\d{1,2}):(\d{2})$/.test(hhmm.trim())) {
    const [h, m] = hhmm.trim().split(':').map(Number);
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      return { hour24: h, minute: m };
    }
  }
  return { hour24: 9, minute: 0 };
}
