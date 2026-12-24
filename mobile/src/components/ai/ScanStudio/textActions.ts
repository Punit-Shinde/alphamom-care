import type { OcrLayout } from '../../../ai/native/CareAssistNative';

/**
 * Pure helpers for the scan screen: words in reading order, what a selection says, which rows
 * look like medicines, and the line a "Set as" medicine is built into. No React here, so the
 * unit tests run them.
 */

export type Box = [number, number, number, number];

/** One word on one page, in reading order (row by row, left to right). */
export interface ScanWord {
  id: string;
  page: number;
  row: number;
  /** Position in the page's reading order. */
  order: number;
  text: string;
  box: Box;
}

export interface ScanPage {
  /** The photo the boxes are measured on (after crop and rotate). */
  uri: string;
  width: number;
  height: number;
  layout: OcrLayout;
}

/** The words of a page in reading order. A row without word boxes counts as one word. */
export function pageWords(page: ScanPage, pageIndex: number): ScanWord[] {
  const out: ScanWord[] = [];
  page.layout.rows.forEach((row, r) => {
    const words = row.words.length ? row.words : [{ text: row.text, box: row.box }];
    for (const w of words) {
      out.push({ id: `${pageIndex}:${out.length}`, page: pageIndex, row: r, order: out.length, text: w.text, box: w.box as Box });
    }
  });
  return out;
}

/** Every word from the first to the last, in reading order (a drag across the photo). */
export function rangeIds(words: ScanWord[], fromId: string, toId: string): string[] {
  const a = words.findIndex((w) => w.id === fromId);
  const b = words.findIndex((w) => w.id === toId);
  if (a < 0 || b < 0) return [];
  const [lo, hi] = a <= b ? [a, b] : [b, a];
  return words.slice(lo, hi + 1).map((w) => w.id);
}

/** All the words of the row a word is on (double tap). */
export function rowIds(words: ScanWord[], id: string): string[] {
  const w = words.find((x) => x.id === id);
  return w ? words.filter((x) => x.page === w.page && x.row === w.row).map((x) => x.id) : [];
}

/** The selected words as text: rows on their own lines, fixed words as she typed them. */
export function selectionText(words: ScanWord[], selected: Set<string>, fixes: Record<string, string> = {}, hidden: Set<string> = new Set()): string {
  const lines: string[] = [];
  let lastRow = '';
  for (const w of words) {
    if (!selected.has(w.id) || hidden.has(w.id)) continue;
    const key = `${w.page}:${w.row}`;
    const t = fixes[w.id] ?? w.text;
    if (key !== lastRow) lines.push(t);
    else lines[lines.length - 1] += ` ${t}`;
    lastRow = key;
  }
  return lines.join('\n').trim();
}

/** The box around some words (photo pixels). */
export function unionBox(words: ScanWord[]): Box {
  if (!words.length) return [0, 0, 0, 0];
  return [
    Math.min(...words.map((w) => w.box[0])),
    Math.min(...words.map((w) => w.box[1])),
    Math.max(...words.map((w) => w.box[2])),
    Math.max(...words.map((w) => w.box[3])),
  ];
}

const MED_ROW =
  /\b(?:tab|tabs|tablet|cap|caps|capsule|syp|syrup|inj|injection|drops?|mg|mcg|ml|iu|od|bd|tds|tid|hs|sos|1-0-1|1-1-1|1-0-0|0-0-1|0-1-0|daily|acid|calcium|iron|vitamin|progesterone|folic|ferrous|metformin|paracetamol|dydrogesterone)\b/i;
const NOT_MED = /^(?:(?:grand\s*)?(?:total|subtotal|gst|gstin|tax|invoice|bill|date|amount|net|thank|pharmacy|address|phone|mob|dl\s*no|cashier|patient|name|age|sex|regd?|reg\.?\s*no|dr\.?|doctor)\b)/i;

/** A row that looks like a medicine line of a bill or prescription ("Find medicines"). */
export function looksLikeMedicineRow(text: string): boolean {
  const t = text.trim();
  return t.length >= 3 && !NOT_MED.test(t) && MED_ROW.test(t) && /[a-z\u0900-\u097f]{3,}/i.test(t);
}

/**
 * Rows that look like medicines, each with its words. A row with no name ("25/50 mg", "S/C")
 * joins the medicine row above it, as prescriptions print one medicine across columns.
 */
export function findMedicineRows(words: ScanWord[], fixes: Record<string, string> = {}, hidden: Set<string> = new Set()): ScanWord[][] {
  const byRow = new Map<string, ScanWord[]>();
  for (const w of words) {
    if (hidden.has(w.id)) continue;
    const k = `${w.page}:${w.row}`;
    if (!byRow.has(k)) byRow.set(k, []);
    byRow.get(k)!.push(w);
  }
  const rows = [...byRow.values()];
  const text = (r: ScanWord[]) => r.map((w) => fixes[w.id] ?? w.text).join(' ');
  const out: ScanWord[][] = [];
  for (const r of rows) {
    const t = text(r);
    const hasName = /[a-z\u0900-\u097f]{4,}/i.test(t.replace(/\b(?:tab|tabs|cap|caps|syp|inj|drops?|mg|mcg|ml|iu|od|bd|tds|tid|hs|sos|s\/c|im|iv|after|before|food|daily)\b/gi, ''));
    if (looksLikeMedicineRow(t) && hasName) out.push([...r]);
    else if (out.length && !hasName && /\d|\b(?:s\/c|im|iv|od|bd|tds|hs)\b/i.test(t)) {
      const last = out[out.length - 1];
      // Only a row right below the medicine joins it
      if (r[0].page === last[0].page && r[0].row - last[last.length - 1].row <= 1) last.push(...r);
    }
  }
  return out;
}

/** The fields a medicine is built from on the photo ("Set as"). */
export type BuildField = 'name' | 'strength' | 'dose' | 'howOften' | 'days' | 'doctor' | 'date';
export const BUILD_FIELDS: BuildField[] = ['name', 'strength', 'dose', 'howOften', 'days', 'doctor', 'date'];

/** The plain line the parser reads a built medicine from. */
export function builtMedicineLine(f: Partial<Record<BuildField, string>>): string {
  const days = (f.days ?? '').trim();
  const parts = [
    f.name,
    f.strength,
    f.dose,
    f.howOften,
    days ? (/^\d+$/.test(days) ? `for ${days} days` : days) : '',
    f.doctor ? `dr ${f.doctor.replace(/^dr\.?\s*/i, '')}` : '',
  ];
  return parts.map((p) => (p ?? '').trim()).filter(Boolean).join(' ');
}

/** The boxes to black out when the photo is kept (photo pixels). */
export function hiddenBoxes(words: ScanWord[], hidden: Set<string>, page: number): Box[] {
  return words.filter((w) => w.page === page && hidden.has(w.id)).map((w) => w.box);
}

/** Too little text to work with: a handwritten slip, a blurred photo. */
export function readPoorly(pages: ScanPage[]): boolean {
  const text = pages.flatMap((p) => p.layout.rows.map((r) => r.text)).join(' ');
  const letters = (text.match(/[a-z\u0900-\u097f]/gi) || []).length;
  const words = text.split(/\s+/).filter((w) => /[a-z\u0900-\u097f]{3,}/i.test(w)).length;
  return letters < 25 || words < 4;
}
