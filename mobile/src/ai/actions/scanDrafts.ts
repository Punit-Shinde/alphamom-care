/**
 * Drafts from a scanned photo: medicine rows of a bill or prescription, a note when nothing
 * reads as a medicine, lab and ultrasound reports, and her typed instruction for the photo.
 */
import { addDays, diffDays, getTodayIstDate } from '@shared/dateUtils';
import { parseReport } from './reportParser';
import { normalizeNumbers } from './numberWords';
import { isDaily, spacedSchedule } from './medicineWords';
import { extractDate } from './dateParse';
import { clip, DRAFT_LIMITS, nextDraftId, SCAN_NOTE_TITLE } from './draftCommon';
import {
  cleanMedicineNameFromLine,
  defaultTimesForFrequency,
  detectFood,
  detectFrequency,
  extractDurationDays,
  extractExplicitTimes,
  INJECTION_ROUTE_RE,
  looksGarbled,
  NAME_WORD_RE,
  parseMedicineLine,
  slotTimes,
} from './medicineLine';
import type { PendingDraft } from './draftTypes';

/**
 * A scanned photo: what she wants done with it, and her own words for it ("add these for 2
 * weeks, morning and night after food").
 */
export interface ScanOptions {
  intent?: 'medicines' | 'note';
  instruction?: string;
}

export function scanNoteDraft(text: string, today: string): PendingDraft {
  return {
    id: nextDraftId(),
    kind: 'note',
    status: 'pending',
    source: 'scan',
    warnings: looksGarbled(text, 'text') ? ['low_ocr'] : undefined,
    note: {
      category: 'doctor_visit',
      date: today,
      moodTag: '',
      title: SCAN_NOTE_TITLE,
      content: clip(text, DRAFT_LIMITS.scanNote),
    },
  };
}

const scanNameKey = (d: PendingDraft) => (d.medicine?.medicineName ?? '').toLowerCase().replace(/[^a-z0-9\u0900-\u097F]/g, '');

/**
 * Two scanned medicine cards with the same key are one medicine read twice: same name, same
 * strength and same times. Use it wherever scanned rows are merged.
 */
export function scanDedupeKey(d: PendingDraft): string {
  const m = d.medicine;
  if (!m) return `${d.kind}:${d.id}`;
  const strength = m.strength.toLowerCase().replace(/\s+/g, '');
  return [scanNameKey(d), strength, m.frequencyType, [...m.reminderTimes].sort().join(',')].join('|');
}

/** Same name, and strength and times that match or are missing on one of them. */
function sameScannedMedicine(a: PendingDraft, b: PendingDraft): boolean {
  if (!a.medicine || !b.medicine || scanNameKey(a) !== scanNameKey(b)) return false;
  const strength = (d: PendingDraft) => d.medicine!.strength.toLowerCase().replace(/\s+/g, '');
  const times = (d: PendingDraft) => [...d.medicine!.reminderTimes].sort().join(',');
  const fits = (x: string, y: string) => !x || !y || x === y;
  return fits(strength(a), strength(b)) && fits(times(a), times(b));
}

/**
 * Cards from a lab or ultrasound report: a pregnancy scan record and the mother's vitals it
 * gives (Hb and thyroid go in the vitals notes). [] when the text is not a report.
 */
export function reportDrafts(text: string, source: PendingDraft['source'], today = getTodayIstDate()): PendingDraft[] {
  const r = parseReport(normalizeNumbers(text), today);
  const out: PendingDraft[] = [];
  if (r.pregScan) out.push({ id: nextDraftId(), kind: 'pregScan', status: 'pending', source, pregScan: r.pregScan });
  if (r.health) out.push({ id: nextDraftId(), kind: 'health', status: 'pending', source, health: r.health });
  return out;
}

/**
 * Her instruction typed with the photo applies to every medicine read from it: times of day,
 * how often, food and course length. What it settles is no longer asked.
 */
/**
 * One line she chose on the scan screen, read as a medicine. Unlike a whole scan, the line is
 * not filtered by "looks like a medicine": she said it is one.
 */
export function parseScanRow(line: string, today = getTodayIstDate()): PendingDraft | null {
  const text = normalizeNumbers(line.trim());
  if (!text) return null;
  const doc = text.match(/\bdr\.?\s+([a-z]+(?:\s+[a-z]+)?)/i);
  return parseMedicineLine(text, 'scan', today, doc ? doc[1].trim() : '');
}

export function applyScanInstruction(drafts: PendingDraft[], instruction: string, today = getTodayIstDate()): PendingDraft[] {
  const text = normalizeNumbers(instruction.trim());
  if (!text) return drafts;
  // "iron for 2 weeks; calcium at night": each part goes to the medicine it names. A part that
  // names none applies to every medicine no part names.
  const clauses = text.split(/[;\n]|\.\s|,\s*(?:and\s+|aur\s+)?|\s(?:and|aur|और|आणि)\s(?=\S+\s+(?:\d|for|at|in|morning|night|after|before|once|twice|ke|की|का|ची|रात|सकाळी|सुबह))/i)
    .map((c) => c.trim())
    .filter(Boolean);
  const nameKey = (d: PendingDraft) =>
    (d.medicine?.medicineName ?? '').toLowerCase().split(/\s+/).find((w) => w.length >= 3 && !/^(?:tab|tablet|cap|syrup|inj)$/.test(w)) ?? '';
  const names = (c: string) => drafts.filter((d) => d.kind === 'medicine' && nameKey(d) && c.toLowerCase().includes(nameKey(d)));
  const named = clauses.filter((c) => names(c).length > 0);
  if (!named.length || drafts.filter((d) => d.kind === 'medicine').length < 2) return applyInstructionLine(drafts, text, today);
  const general = clauses.filter((c) => !names(c).length).join(', ');
  const namedIds = new Set(named.flatMap((c) => names(c).map((d) => d.id)));
  return drafts.map((d) => {
    if (d.kind !== 'medicine' || !d.medicine) return d;
    let next = [d];
    if (!namedIds.has(d.id) && general) next = applyInstructionLine(next, general, today);
    for (const c of named) if (names(c).some((x) => x.id === d.id)) next = applyInstructionLine(next, c, today);
    return next[0];
  });
}

/** One instruction applied to every medicine card given. */
function applyInstructionLine(drafts: PendingDraft[], line: string, today: string): PendingDraft[] {
  let times = extractExplicitTimes(line);
  if (times.length === 0) times = slotTimes(line);
  const freqWords = /\b(tds|tid|three\s*times|thrice|bd|bid|twice|two\s*times|once)\b|तीन बार|दो बार|दोन वेळा|तीनदा|दोनदा/i.test(line);
  let frequencyType = detectFrequency(line);
  const spaced = spacedSchedule(line);
  if (times.length === 0 && freqWords) times = defaultTimesForFrequency(frequencyType);
  if (isDaily(frequencyType)) {
    if (times.length >= 3) frequencyType = 'three_times_daily';
    else if (times.length === 2) frequencyType = 'twice_daily';
    else if (times.length === 1) frequencyType = 'once_daily';
  }
  const food = detectFood(line);
  const days = extractDurationDays(line);
  const startDate = extractDate(line, today, 'future');
  return drafts.map((d) => {
    if (d.kind !== 'medicine' || !d.medicine) return d;
    const m = { ...d.medicine };
    let asks = d.asks ?? [];
    if (times.length) {
      m.reminderTimes = times;
      // Times alone keep a weekly or alternate-day medicine as it is
      if (isDaily(m.frequencyType) || !isDaily(frequencyType)) m.frequencyType = frequencyType;
      asks = asks.filter((a) => a.key !== 'medTimes');
    }
    if (spaced && spaced !== 'ask') {
      m.frequencyType = spaced.frequencyType;
      m.frequencyConfig = spaced.intervalDays ? { intervalDays: spaced.intervalDays } : undefined;
    } else if (spaced === 'ask' && !asks.some((a) => a.key === 'medFreq')) {
      asks = [{ key: 'medFreq' }, ...asks];
    }
    if (food !== 'no_instruction') {
      m.foodInstruction = food;
      asks = asks.filter((a) => a.key !== 'medFood');
    }
    if (startDate) m.startDate = startDate;
    if (days) {
      m.endDate = addDays(m.startDate, Math.max(1, Math.min(180, days)) - 1);
      asks = asks.filter((a) => a.key !== 'medDays');
    } else if (startDate) {
      // Same course length from the new start
      m.endDate = addDays(startDate, Math.max(0, diffDays(d.medicine.startDate, d.medicine.endDate)));
    }
    const warnings = (d.warnings ?? []).filter((w) => !(w === 'missing_time' && m.reminderTimes.length));
    return { ...d, medicine: m, asks, warnings: warnings.length ? warnings : undefined };
  });
}

/**
 * A whole scanned bill or prescription: each medicine-like row becomes a card. When no row reads
 * as a medicine, the text is offered as a note for the doctor.
 */
export function parseScanText(text: string, today: string, scan: ScanOptions, sharedDoctor: string): PendingDraft[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 2)
    // Header and footer rows; an item row keeps its price or expiry on the same line, so only the start counts
    .filter(
      (l) =>
        !/^(?:grand\s*)?(?:total|subtotal|gst|gstin|tax|invoice|bill|date|amount|net|thank|pharmacy|address|phone|mob|dl\s*no|cashier)\b/i.test(l)
    );
  // Prescriptions print name, strength, route and dose in columns, and the photo reader can
  // return each column piece on its own line. A line with no name ("25/50/100 mg", "S/C",
  // "OD") belongs to the medicine above it, so rows are rebuilt before parsing.
  const rows: string[] = [];
  for (const line of lines) {
    const hasName = NAME_WORD_RE.test(cleanMedicineNameFromLine(line));
    if (hasName || rows.length === 0) rows.push(line);
    else rows[rows.length - 1] += ` ${line}`;
  }
  const looksLikeMed = (row: string) =>
    /\b(tab|tabs|cap|caps|syp|inj|drops|mg|mcg|ml|iu|1-0-1|1-1-1|1-0-0|0-0-1|od|bd|tds|daily|acid|calcium|iron|vitamin|progesterone|folic)\b/i.test(row) ||
    INJECTION_ROUTE_RE.test(row);
  const medDrafts: PendingDraft[] = [];
  for (const row of rows) {
    if (!looksLikeMed(row)) continue;
    const d = parseMedicineLine(row, 'scan', today, sharedDoctor);
    if (!d?.medicine) continue;
    // The same medicine read twice (both sides of a bill, a repeated row) is one card. Two
    // strengths or two schedules of one medicine ("Progesterone 200 mg 1-0-0" and "100 mg
    // 0-0-1") are two cards. A repeat missing the strength or times fills in what it can.
    const same = medDrafts.find((x) => sameScannedMedicine(x, d));
    if (same?.medicine) {
      const m = same.medicine;
      if (!m.strength && d.medicine.strength) same.medicine = { ...m, strength: d.medicine.strength };
      continue;
    }
    medDrafts.push(d);
  }
  if (medDrafts.length > 0) return scan.instruction ? applyScanInstruction(medDrafts, scan.instruction, today) : medDrafts;
  // Fallback: offer the scanned text as a Care Note for Doctor / General review
  return [scanNoteDraft(text, today)];
}
