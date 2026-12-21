/** Pure helpers for the charts: axis ticks, date positions, interpolation. */

/** "Nice" round tick values (1, 2, 2.5 or 5 times a power of ten) covering [min, max]. */
export function niceTicks(min: number, max: number, target = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [];
  if (max === min) {
    max += 1;
    min -= 1;
  }
  const raw = (max - min) / Math.max(1, target);
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow;
  const start = Math.floor(min / step) * step;
  const end = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = start; v <= end + step / 1000; v += step) out.push(Number(v.toFixed(6)));
  return out;
}

/** Whole tick values for counts like weeks or months, about `target` of them. */
export function integerTicks(min: number, max: number, target = 4): number[] {
  const ticks = niceTicks(min, max, target).filter((v) => Number.isInteger(v));
  return ticks.length >= 2 ? ticks : [Math.floor(min), Math.ceil(max)];
}

const DAY_MS = 86_400_000;

/** A YYYY-MM-DD date as a day number, so dates sit at their real distance on the x-axis. */
export function dayNumber(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function isoFromDay(day: number): string {
  return new Date(day * DAY_MS).toISOString().slice(0, 10);
}

/** About `target` date ticks between two day numbers, on whole days. */
export function dayTicks(min: number, max: number, target = 4): number[] {
  if (max - min < 1) return [min];
  const n = Math.min(target, Math.max(1, Math.round(max - min)));
  const out: number[] = [];
  for (let i = 0; i <= n; i++) out.push(Math.round(min + ((max - min) * i) / n));
  return [...new Set(out)];
}

/** Value of a line at x, from the points either side (null outside the line). */
export function interpolate(points: { x: number; y: number }[], x: number): number | null {
  if (points.length === 0) return null;
  if (x < points[0].x || x > points[points.length - 1].x) return null;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (p.x === x) return p.y;
    const next = points[i + 1];
    if (next && x > p.x && x < next.x) return p.y + ((next.y - p.y) * (x - p.x)) / (next.x - p.x);
  }
  return null;
}

/** Index of the value in a sorted list closest to x. */
export function nearestIndex(sorted: number[], x: number): number {
  let best = 0;
  for (let i = 1; i < sorted.length; i++) {
    if (Math.abs(sorted[i] - x) < Math.abs(sorted[best] - x)) best = i;
  }
  return best;
}

/** Short tick date: "12 Dec" in the app's language (falls back to 12/12). */
export function shortDate(iso: string, lang: 'en' | 'hi' | 'mr'): string {
  const [y, m, d] = iso.split('-').map(Number);
  try {
    const loc = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-GB';
    return new Intl.DateTimeFormat(loc, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
  } catch {
    return `${d}/${m}`;
  }
}

/** Trims a number for labels: 62.5, 7, 0.35 (no trailing zeros). */
export function fmtNum(v: number, decimals = 1): string {
  return String(Number(v.toFixed(decimals)));
}
