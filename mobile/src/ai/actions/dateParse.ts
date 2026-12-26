/** Dates in a message: today, yesterday, tomorrow, N days ago, in N days, weekdays, 15 March, 15/03/2026. */
import { addDays, getDayOfWeek } from '@shared/dateUtils';

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};
// Full names only: "sat" or "sun" inside a sentence is rarely a day
const WEEKDAYS: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
export const pad = (n: number) => String(n).padStart(2, '0');

function validIso(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/**
 * Finds a date in the message. `direction` says which way a date without a year leans:
 * a period or a reading is in the past, an appointment is ahead.
 */
export function extractDate(text: string, today: string, direction: 'past' | 'future'): string | null {
  const low = ` ${text.toLowerCase()} `;
  const iso = low.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (iso) return validIso(+iso[1], +iso[2], +iso[3]);
  const dmy = low.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/);
  if (dmy) return validIso(+dmy[3], +dmy[2], +dmy[1]);
  // "on 12/12" without a year (not "1-0-1" doses, "6.5 kg" or "120/80")
  // "1/2 tablet" is half a tablet, not 1 February
  const dm2 = low.match(
    /(?<![\d/-])(\d{1,2})[/-](\d{1,2})(?![\d/-])(?!\s*(?:(?:a|an|of\s+a)\s+)?(?:tab|tabs|tablets?|caps?|capsules?|pills?|goli|sachets?|drops?|spoons?|ml|mg|mcg|गोली|गोळी|टैबलेट|टॅबलेट|कैप्सूल|कॅप्सूल)(?![a-z\u0900-\u097F]))/
  );
  if (dm2) {
    const thisYear = Number(today.slice(0, 4));
    const c = validIso(thisYear, +dm2[2], +dm2[1]);
    if (c) {
      if (direction === 'past' && c > today) return validIso(thisYear - 1, +dm2[2], +dm2[1]);
      if (direction === 'future' && c < today) return validIso(thisYear + 1, +dm2[2], +dm2[1]);
      return c;
    }
  }

  if (/\bday before yesterday\b|परसों|parso/.test(low) && direction === 'past') return addDays(today, -2);
  if (/\bday after tomorrow\b|परसों|parso/.test(low) && direction === 'future') return addDays(today, 2);
  // Devanagari has no \b in JS regex: match whole words between spaces or punctuation
  const dev = (w: string) => new RegExp(`[\\s,.!?।]${w}[\\s,.!?।]`).test(low);
  if (/\byesterday\b|\bkaal\b/.test(low) || dev('काल')) return addDays(today, -1);
  if (/\btomorrow\b|\budya\b/.test(low) || dev('उद्या')) return addDays(today, 1);
  // Hindi "kal" means both yesterday and tomorrow: the kind of entry decides
  if (/\bkal\b/.test(low) || dev('कल')) return addDays(today, direction === 'past' ? -1 : 1);
  if (/\btoday\b|\btonight\b|\bthis morning\b|\baaj\b/.test(low) || dev('आज')) return today;

  const ago = low.match(/\b(\d{1,3})\s*days?\s*ago\b|\b(\d{1,3})\s*(?:din|दिन)\s*(?:pehle|pahle|पहले)/);
  if (ago) return addDays(today, -Number(ago[1] ?? ago[2]));
  const ahead = low.match(/\bin\s+(\d{1,3})\s*days?\b|\bafter\s+(\d{1,3})\s*days?\b/);
  if (ahead) return addDays(today, Number(ahead[1] ?? ahead[2]));

  const monthNames = Object.keys(MONTHS).join('|');
  const dm = low.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:of\\s+)?(${monthNames})\\b\\.?(?:,?\\s*(\\d{4}))?`));
  const md = low.match(new RegExp(`\\b(${monthNames})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s*(\\d{4}))?`));
  const parts = dm ? { d: +dm[1], m: MONTHS[dm[2]], y: dm[3] } : md ? { d: +md[2], m: MONTHS[md[1]], y: md[3] } : null;
  if (parts) {
    const thisYear = Number(today.slice(0, 4));
    if (parts.y) return validIso(+parts.y, parts.m, parts.d);
    const candidate = validIso(thisYear, parts.m, parts.d);
    if (!candidate) return null;
    if (direction === 'past' && candidate > today) return validIso(thisYear - 1, parts.m, parts.d);
    if (direction === 'future' && candidate < today) return validIso(thisYear + 1, parts.m, parts.d);
    return candidate;
  }

  const wd = low.match(/\b(last|next|this|on)?\s*(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
  if (wd) {
    const target = WEEKDAYS[wd[2]];
    const now = getDayOfWeek(today);
    if (direction === 'past' || wd[1] === 'last') {
      const back = (now - target + 7) % 7 || 7;
      return addDays(today, -back);
    }
    const fwd = (target - now + 7) % 7 || 7;
    return addDays(today, fwd);
  }
  return null;
}
