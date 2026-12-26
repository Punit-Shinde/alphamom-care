/**
 * Turns a typed or spoken request, or a scanned photo's text, into draft cards she reviews
 * before anything is saved. Questions return no drafts, so they reach Alphi.
 *
 * This file holds only the order in which a message is tried; the pieces live in:
 * - saveIntent.ts: is it a save request at all, command words
 * - dateParse.ts: dates in the message
 * - medicineLine.ts: one medicine from a line
 * - scanDrafts.ts: scanned bills, prescriptions, reports and her instruction for a photo
 * - editDraft.ts, recordDrafts.ts: one builder per kind of record
 * - childOwner.ts: "for my son" / a child's name makes a medicine the child's
 */
import { getTodayIstDate } from '@shared/dateUtils';
import { reportKind } from './reportParser';
import { normalizeNumbers } from './numberWords';
import { ABOUT_A_DOSE, parseDoseLog } from './doseLog';
import { FAMILY_SHARING_ENABLED } from '../../config/features';
import type { AlphiPage } from '../store';
import type { PendingDraft } from './draftTypes';
import {
  APPT_DEV,
  APPT_RE,
  hasAny,
  MED_DEV,
  MED_RE,
  nextDraftId,
  NOTE_DEV,
  NOTE_RE,
  PERIOD_DEV,
  PERIOD_RE,
  POLITE,
  VAX_RE,
} from './draftCommon';
import { isEditCommand, isSaveRequest, RESTRICTED_START } from './saveIntent';
import { extractDate } from './dateParse';
import { cleanMedicineNameFromLine, extractExplicitTimes, parseMedicineLine } from './medicineLine';
import { parseScanText, reportDrafts, scanNoteDraft, type ScanOptions } from './scanDrafts';
import { editDraft } from './editDraft';
import {
  appointmentDraft,
  dailyLogDraft,
  doctorDraft,
  familyDraft,
  healthDraft,
  noteDraft,
  periodDraft,
  vaccineDraft,
  type DraftContext,
} from './recordDrafts';

// Everything other code imports from here keeps working
export { DRAFT_LIMITS, RELATIONS, SCAN_NOTE_TITLE } from './draftCommon';
export { EDIT_START, RESTRICTED_START, isSaveRequest } from './saveIntent';
export { extractDate } from './dateParse';
export { defaultTimesForFrequency, looksGarbled } from './medicineLine';
export { applyScanInstruction, parseScanRow, reportDrafts, scanDedupeKey, type ScanOptions } from './scanDrafts';
export { assignChildOwner } from './childOwner';

export function parseTextToDrafts(
  rawText: string,
  source: 'voice' | 'scan' | 'chat',
  today = getTodayIstDate(),
  scan: ScanOptions = {}
): PendingDraft[] {
  // Spoken and typed numbers in any of the three languages read as digits ("दो हफ्ते" = "2 हफ्ते")
  const text = normalizeNumbers(rawText.trim());
  if (!text) return [];
  // She asked for a note: the photo's text is kept as it is, nothing is read as a medicine
  if (source === 'scan' && scan.intent === 'note') return [scanNoteDraft(text, today)];
  const low = text.toLowerCase();
  // A scan report told in chat ("scan report: baby weight 1.2 kg, all normal")
  if (source !== 'scan' && reportKind(text) === 'scan' && /\b(?:report|scan|usg|ultra\s*sound|sonography)\b/i.test(text)) {
    const fromReport = reportDrafts(text, source, today).filter((d) => d.kind === 'pregScan');
    if (fromReport.length) return fromReport;
  }

  // Extract doctor name if mentioned
  const docMatch = text.match(/\bdr\.?\s+([a-z]+(?:\s+(?!on\b|at\b|for\b|in\b|tomorrow\b|today\b)[a-z]+)?)/i);
  const sharedDoctor = docMatch ? docMatch[1].trim() : '';

  // 1. Scanned Pharmacy Bill / Prescription: parse each medicine-like line
  if (source === 'scan') return parseScanText(text, today, scan, sharedDoctor);

  // 2. Chat / Voice: only an explicit request to save makes a draft
  if (!isSaveRequest(text)) return [];
  const redirect = (page: AlphiPage): PendingDraft[] => [
    { id: nextDraftId(), kind: 'redirect', status: 'pending', source, redirect: { page } },
  ];
  const isAppt = APPT_RE.test(low) || hasAny(low, APPT_DEV) || /\b(reschedule|postpone|prepone)\b/i.test(low);
  const isDoctorWord = /\b(?:doctor|dr\.?)(?=\s|$)|डॉक्टर/i.test(low);
  const phoneM = text.match(/(?:\+?91[\s-]?)?\b([6-9]\d{4}\s?\d{5})\b/);
  const pageFor = (): AlphiPage | null =>
    isAppt
      ? 'appointments'
      : /\bnotes?\b|नोट|नोंद/i.test(low)
        ? 'careNotes'
        : FAMILY_SHARING_ENABLED && /\b(family|caregiver)\b|परिवार|कुटुंब/i.test(low)
          ? 'family'
          : VAX_RE.test(low) || /\b(child|baby|son|daughter|kid|growth|height)\b|बच्च|बाळ/i.test(low)
            ? 'children'
            : /\b(ivf|iui|embryo|transfer|scan|ultrasound|milestone|pregnan\w*|lmp|due date)\b|प्रेग्न|गर्भ|गरोदर/i.test(low)
              ? 'pregnancy'
              : PERIOD_RE.test(low) || hasAny(low, PERIOD_DEV) || /\bcycle\b/i.test(low)
                ? 'fertility'
                : /\b(weight|bp|blood pressure|sugar|reading|vitals)\b|वजन|बीपी|शुगर/i.test(low)
                  ? 'health'
                  : /\b(daily log|sleep|water)\b/i.test(low)
                    ? 'home'
                    : isDoctorWord
                      ? 'doctors'
                      : /\b(pharmacy|chemist)\b/i.test(low)
                        ? 'pharmacy'
                        : /\b(backup|restore|language|setting|settings|account|profile|notification|alarm sound|password)\b|भाषा|सेटिंग/i.test(low)
                          ? 'settings'
                          : MED_RE.test(low) || hasAny(low, MED_DEV)
                            ? 'medList'
                            : null;
  // What every record builder needs to know about the message
  const ctx: DraftContext = { text, low, today, source, sharedDoctor, explicitNote: /\bnote\b|नोट|नोंद/i.test(low), isAppt, phoneM };

  // Deleting, stopping, pausing or cancelling: open the page where it is done
  // Reminder settings (sound, quiet hours, on / off) are on the Settings page
  if (/\b(?:turn|switch)\s+(?:off|on)\b.*\b(?:reminders?|notifications?|alarms?)\b|\b(?:reminders?|notifications?|alarms?)\b.*\b(?:off|on|mute|silent|sound|volume)\b/i.test(low) && !MED_RE.test(low.replace(/\b(?:dose|doses)\b/g, ''))) return redirect('settings');
  if (RESTRICTED_START.test(text.replace(POLITE, ''))) {
    // "stop", "cancel", "delete everything": no object named, so no card; Alphi asks instead
    const rest = text
      .replace(POLITE, '')
      .replace(RESTRICTED_START, ' ')
      .replace(/\b(?:it|this|that|them|all|everything|every\s*thing|sab|sabhi|kuch|please|now|abhi|the|my|off|on)\b|सब|सब कुछ|सगळं|सगळे|सर्व|करो|करा|दो/gi, ' ')
      .trim();
    if (!rest || /\b(?:all|everything)\b|सब|सगळ|सर्व/i.test(low)) return [];
    return redirect(pageFor() ?? 'medList');
  }

  // Things only the app's own forms handle: a child, growth, a custom vaccine, pregnancy and IVF setup, settings
  if (
    /\b(?:child|baby|son|daughter|kid)\b.*\b(?:profile|details)\b|\badd\s+(?:a\s+|my\s+|new\s+)?(?:child|baby|son|daughter|kid)\b|\b(?:growth|height|head circumference)\b|\bcustom vaccine\b/i.test(low)
  ) {
    return redirect('children');
  }
  if (
    /\b(?:ivf|iui)\s+cycle|\bembryo\s+transfer|\begg\s+retrieval|\b(?:ultrasound|scan|sonography)\s+(?:report|result|record|finding)s?|\bmilestone|\b(?:start|set\s*up|add|new)\s+(?:a\s+|my\s+)?pregnancy\b|\blmp\b|\bdue date\b/i.test(low) &&
    !isAppt &&
    !/\bnote\b/i.test(low) &&
    !MED_RE.test(low)
  ) {
    return redirect('pregnancy');
  }
  if (/\b(backup|restore|language|settings?|password|alarm sound|notification settings?)\b|भाषा|सेटिंग/i.test(low)) return redirect('settings');
  if (/\bcycle (?:length|settings?)\b/i.test(low)) return redirect('fertility');

  // Changing something saved: a medicine, an appointment or a doctor's phone here; the rest on its page
  if (isEditCommand(text.replace(POLITE, ''))) {
    const target: 'medicine' | 'appointment' | 'doctor' | null = isAppt
      ? 'appointment'
      : isDoctorWord && (phoneM || /\b(phone|number|mobile|contact)\b|नंबर/i.test(low))
        ? 'doctor'
        : pageFor() && !['medList', 'home'].includes(pageFor()!)
          ? null
          : 'medicine';
    if (!target) return redirect(pageFor()!);
    return editDraft(ctx, target);
  }

  // A child's vaccine given ("Aarav got BCG today", "mark penta 1 as given")
  const vaccine = vaccineDraft(ctx);
  if (vaccine) return vaccine;

  // A family member being cared for ("add my mother Sunita to family, 98xxxxxxxx")
  const family = familyDraft(ctx);
  if (family) return family;

  const isNote = NOTE_RE.test(low) || hasAny(low, NOTE_DEV);
  // "I took my progesterone" marks a dose; which dose is asked once today's doses are known
  const aboutADose = ABOUT_A_DOSE.test(low);
  const { explicitNote } = ctx;

  // Period intent ("add a note about my period cramps" is a note, not a new period)
  if ((PERIOD_RE.test(low) || hasAny(low, PERIOD_DEV)) && !explicitNote && !aboutADose) {
    return periodDraft(ctx);
  }

  // Marking a dose taken or skipped: one card per medicine named
  if (aboutADose && !explicitNote && !PERIOD_RE.test(low) && !hasAny(low, PERIOD_DEV)) {
    return parseDoseLog(text, source, today, {
      cleanName: cleanMedicineNameFromLine,
      explicitTimes: extractExplicitTimes,
      pastDate: (t) => extractDate(t, today, 'past'),
      nextId: nextDraftId,
    });
  }

  const doctor = doctorDraft(ctx);
  if (doctor) return doctor;
  const appointment = appointmentDraft(ctx);
  if (appointment) return appointment;
  const dailyLog = dailyLogDraft(ctx);
  if (dailyLog) return dailyLog;
  const health = healthDraft(ctx);
  if (health) return health;

  // Medicine intent (before notes, so "add folic acid, I feel better on it" is still a medicine).
  if ((MED_RE.test(low) || hasAny(low, MED_DEV)) && !explicitNote && !aboutADose) {
    const medDraft = parseMedicineLine(text, source, today, sharedDoctor);
    if (medDraft) return [medDraft];
  }

  // "add doxinate at 10 pm": no medicine word, but a reminder time or a dose schedule and no note
  // words. A name the app does not know is still a medicine when it comes with when to take it.
  const doseSchedule =
    extractExplicitTimes(text).length > 0 ||
    /\b(?:once|twice|thrice|daily|every day|after food|before food|morning and night|at bedtime|bedtime|at night|in the morning|every morning|every night|bd|tds|od|1-0-1|1-1-1|\d\s*times?\s*(?:a|per)\s*day)\b/i.test(low);
  if (doseSchedule && !isNote && !aboutADose && !isAppt && !isDoctorWord) {
    const medDraft = parseMedicineLine(text, source, today, sharedDoctor);
    if (medDraft) return [medDraft];
  }

  // Note intent, and anything else the user explicitly asked to save
  return noteDraft(ctx, isNote);
}
