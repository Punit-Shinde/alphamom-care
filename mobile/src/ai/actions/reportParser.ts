import { getTodayIstDate } from '@shared/dateUtils';
import type { HealthDraftData, PregScanDraftData } from './draftTypes';

/**
 * Lab and scan reports read from a photo (or typed in chat): the numbers that belong in Health
 * Vitals (BP, sugar, weight; Hb and thyroid go in its notes) and in a pregnancy scan record
 * (which scan, weeks, due date, baby's weight, heartbeat). Anything else stays in the note the
 * report is kept as. Pure: the unit tests run it.
 */

export interface ReportResult {
  health?: HealthDraftData;
  pregScan?: PregScanDraftData;
}

const num = (s: string) => s.replace(/,/g, '.');

/** "20/12/2026", "20-12-26", "20.12.2026" (Indian day-first) → 2026-12-20; '' when not a real date. */
export function reportDate(d: string, m: string, y: string): string {
  const yy = y.length === 2 ? `20${y}` : y;
  const dd = Number(d);
  const mm = Number(m);
  if (!(mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31)) return '';
  const iso = `${yy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
  const back = new Date(`${iso}T00:00:00Z`);
  return back.getUTCDate() === dd ? iso : '';
}

const DATE = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/;

/** The report's own date ("Date: 20/12/2026", "Reported on 20-12-2026"), else today. */
function reportDay(text: string, today: string): string {
  const m = text.match(new RegExp(`\\b(?:date|dated|reported(?:\\s+on)?|collected(?:\\s+on)?|sample\\s+date)\\b[^0-9\\n]{0,12}${DATE.source}`, 'i'));
  const iso = m ? reportDate(m[1], m[2], m[3]) : '';
  // A future date is a misread; a report older than a year is not today's vitals either
  return iso && iso <= today ? iso : today;
}

const SCAN_WORDS =
  /\b(?:ultra\s*-?\s*sound|usg|sonography|obstetric|anomaly\s+scan|tiffa|nt\s+scan|nuchal|growth\s+scan|dating\s+scan|doppler|gestational\s+age|crl|bpd|efw|fhr|f\.h\.r|fetal|foetal|scan\s+report|baby\s+weight)\b/i;
const LAB_WORDS = /\b(?:ha?emoglobin|hb|blood\s+sugar|glucose|fbs|ppbs|rbs|hba1c|tsh|cbc|blood\s+pressure|bp)\b/i;

/** Which kind of report a text looks like, or '' for neither. */
export function reportKind(text: string): 'scan' | 'lab' | '' {
  if (SCAN_WORDS.test(text)) return 'scan';
  if (LAB_WORDS.test(text) && /\d/.test(text)) return 'lab';
  return '';
}

function scanType(text: string): string {
  if (/\b(?:nt\s+scan|nuchal)\b/i.test(text)) return 'NT Scan';
  if (/\b(?:anomaly\s+scan|tiffa|level\s*(?:ii|2)\s+(?:scan|usg)|anatomy\s+scan)\b/i.test(text)) return 'Anomaly Scan (TIFFA)';
  if (/\bdoppler\b/i.test(text)) return 'Doppler Scan';
  if (/\bgrowth\s+scan\b/i.test(text)) return 'Growth Scan';
  if (/\bdating\s+scan\b|\bviability\b/i.test(text)) return 'Dating Scan';
  return 'Ultrasound';
}

/** Mother's numbers, never the baby's ("fetal weight 1.2 kg" is not her weight). */
function vitals(text: string, day: string): HealthDraftData | undefined {
  const notes: string[] = [];
  const bp = text.match(/\b(?:bp|b\.p\.|blood\s+pressure)\b[^0-9\n]{0,12}(\d{2,3})\s*\/\s*(\d{2,3})/i);
  const sugar =
    text.match(/\b(?:fbs|fasting(?:\s+blood)?(?:\s+(?:sugar|glucose))?)\b[^0-9\n]{0,20}(\d{2,3}(?:\.\d)?)/i) ??
    text.match(/\b(?:rbs|random(?:\s+blood)?\s+(?:sugar|glucose)|blood\s+(?:sugar|glucose)|glucose)\b[^0-9\n]{0,20}(\d{2,3}(?:\.\d)?)/i) ??
    text.match(/\b(?:ppbs|post\s*-?\s*prandial(?:\s+blood)?(?:\s+(?:sugar|glucose))?)\b[^0-9\n]{0,20}(\d{2,3}(?:\.\d)?)/i);
  const pp = text.match(/\b(?:ppbs|post\s*-?\s*prandial(?:\s+blood)?(?:\s+(?:sugar|glucose))?)\b[^0-9\n]{0,20}(\d{2,3}(?:\.\d)?)/i);
  const wt = text.match(/(?<!(?:fetal|foetal|baby|estimated|birth)\s)\b(?:weight|wt)\b[^0-9\n]{0,10}(\d{2,3}(?:[.,]\d{1,2})?)\s*kg\b/i);
  const hb = text.match(/\b(?:ha?emoglobin|hb|h\.b\.)\b(?:\s*\([^)]*\))?[^0-9\n]{0,15}(\d{1,2}(?:[.,]\d{1,2})?)/i);
  const tsh = text.match(/\btsh\b[^0-9\n]{0,15}(\d{1,3}(?:[.,]\d{1,3})?)/i);
  const a1c = text.match(/\bhba1c\b[^0-9\n]{0,15}(\d{1,2}(?:[.,]\d)?)/i);
  if (hb && Number(num(hb[1])) >= 3 && Number(num(hb[1])) <= 25) notes.push(`Hb ${num(hb[1])} g/dL`);
  if (tsh) notes.push(`TSH ${num(tsh[1])}`);
  if (a1c) notes.push(`HbA1c ${num(a1c[1])}%`);
  if (pp && sugar && pp[1] !== sugar[1]) notes.push(`PP sugar ${pp[1]} mg/dL`);
  const h: HealthDraftData = {
    date: day,
    weightKg: wt ? num(wt[1]) : '',
    bloodPressure: bp ? `${bp[1]}/${bp[2]}` : '',
    bloodSugar: sugar ? sugar[1] : '',
    notes: notes.join(', '),
  };
  return h.weightKg || h.bloodPressure || h.bloodSugar || h.notes ? h : undefined;
}

function pregScan(text: string, day: string): PregScanDraftData | undefined {
  const parts: string[] = [];
  const ga =
    text.match(/(\d{1,2})\s*(?:w|wk|wks|weeks?)\s*(?:\+|and|,)?\s*(\d)\s*(?:d|days?)\b/i) ??
    text.match(/\b(?:gestational\s+age|ga)\b[^0-9\n]{0,12}(\d{1,2})(?:\s*(?:w|wks?|weeks?))?(?:\s*\+?\s*(\d)\s*d)?/i);
  const edd = text.match(new RegExp(`\\b(?:edd|e\\.d\\.d\\.?|due\\s+date|expected\\s+date\\s+of\\s+delivery)\\b[^0-9\\n]{0,20}${DATE.source}`, 'i'));
  const efw = text.match(/\b(?:efw|estimated\s+fo?etal\s+weight|fo?etal\s+weight|baby(?:'s)?\s+weight)\b[^0-9\n]{0,15}(\d+(?:[.,]\d+)?)\s*(kg|kgs|g|gm|gms|grams?)\b/i);
  const fhr = text.match(/\b(?:fhr|f\.h\.r\.?|fo?etal\s+heart\s+rate|heart\s+rate)\b[^0-9\n]{0,12}(\d{2,3})/i);
  const eddIso = edd ? reportDate(edd[1], edd[2], edd[3]) : '';
  const weeks = ga ? Number(ga[1]) : NaN;
  const days = ga && ga[2] ? Number(ga[2]) : 0;
  const gaOk = weeks >= 4 && weeks <= 42 && days <= 6;
  if (gaOk) parts.push(`${weeks} weeks ${days} days`);
  if (eddIso) parts.push(`EDD ${eddIso.split('-').reverse().join('-')}`);
  if (efw) {
    const v = num(efw[1]);
    parts.push(`Baby weight ${v} ${/^k/i.test(efw[2]) ? 'kg' : 'g'}`);
  }
  if (fhr && Number(fhr[1]) >= 60 && Number(fhr[1]) <= 220) parts.push(`Heartbeat ${fhr[1]} bpm`);
  if (/\b(?:all\s+normal|normal\s+study|no\s+(?:obvious\s+)?(?:abnormality|anomaly)|within\s+normal\s+limits)\b/i.test(text)) parts.push('Normal');
  if (!parts.length) return undefined;
  return {
    date: day,
    scanType: scanType(text),
    findings: parts.join(' • '),
    gaWeeks: gaOk ? weeks : undefined,
    gaDays: gaOk ? days : undefined,
    eddDate: eddIso || undefined,
  };
}

/** The vitals and the pregnancy scan record a report gives (either, both or neither). */
export function parseReport(text: string, today = getTodayIstDate()): ReportResult {
  const kind = reportKind(text);
  if (!kind) return {};
  const day = reportDay(text, today);
  const out: ReportResult = {};
  if (kind === 'scan') {
    const s = pregScan(text, day);
    if (s) out.pregScan = s;
  }
  const h = vitals(text, day);
  if (h) out.health = h;
  return out;
}
