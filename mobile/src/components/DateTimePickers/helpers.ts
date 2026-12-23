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

/**
 * Digits typed into a date box, shown with the dashes of her date format as she types:
 * "2112" -> "21-12", "21122026" -> "21-12-2026" (DD-MM-YYYY), "20261221" -> "2026-12-21".
 */
export function maskTypedDate(text: string, fmt: 'DD-MM-YYYY' | 'MM-DD-YYYY' | 'YYYY-MM-DD'): string {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  const cuts = fmt === 'YYYY-MM-DD' ? [4, 6] : [2, 4];
  let out = '';
  for (let i = 0; i < digits.length; i++) {
    if (cuts.includes(i)) out += '-';
    out += digits[i];
  }
  return out;
}

/** A typed date in her format to YYYY-MM-DD, or null when it is not a real calendar date. */
export function parseTypedDate(text: string, fmt: 'DD-MM-YYYY' | 'MM-DD-YYYY' | 'YYYY-MM-DD'): string | null {
  const digits = text.replace(/\D/g, '');
  if (digits.length !== 8) return null;
  const [y, m, d] =
    fmt === 'YYYY-MM-DD'
      ? [digits.slice(0, 4), digits.slice(4, 6), digits.slice(6, 8)]
      : fmt === 'MM-DD-YYYY'
        ? [digits.slice(4, 8), digits.slice(0, 2), digits.slice(2, 4)]
        : [digits.slice(4, 8), digits.slice(2, 4), digits.slice(0, 2)];
  const year = Number(y);
  const month = Number(m);
  const day = Number(d);
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1) return null;
  // 31-02 and the like are not dates
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > last) return null;
  return `${y}-${m}-${d}`;
}
