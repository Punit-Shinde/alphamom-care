import { addDays, getTodayIstDate } from '@shared/dateUtils';
import type { MedicineDraftData, PendingDraft } from './draftTypes';

let draftSeq = 0;
const nextDraftId = () => `draft_${Date.now().toString(36)}_${++draftSeq}`;

function detectForm(line: string): MedicineDraftData['form'] {
  const low = line.toLowerCase();
  if (/\b(tab|tablet|tablets)\b/.test(low)) return 'Tablet';
  if (/\b(cap|capsule|capsules)\b/.test(low)) return 'Capsule';
  if (/\b(syp|syrup|liquid|susp)\b/.test(low)) return 'Syrup';
  if (/\b(inj|injection|shot)\b/.test(low)) return 'Injection';
  if (/\b(drop|drops)\b/.test(low)) return 'Drops';
  if (/\b(powder)\b/.test(low)) return 'Powder';
  if (/\b(sachet)\b/.test(low)) return 'Sachet';
  return 'Tablet';
}

function defaultUnitForForm(form: MedicineDraftData['form']): string {
  switch (form) {
    case 'Tablet':
      return 'Tablet';
    case 'Capsule':
      return 'Capsules';
    case 'Syrup':
      return 'ml';
    case 'Injection':
      return 'Injections';
    case 'Drops':
      return 'Drops';
    case 'Sachet':
      return 'Sachets';
    default:
      return form;
  }
}

function detectFood(line: string): MedicineDraftData['foodInstruction'] {
  const low = line.toLowerCase();
  if (/before\s+(food|meal|breakfast|lunch|dinner)|khane\s+se\s+pehle|empty\s+stomach/.test(low)) {
    return 'before_food';
  }
  if (/after\s+(food|meal|breakfast|lunch|dinner)|khane\s+ke\s+baad/.test(low)) {
    return 'after_food';
  }
  return 'no_instruction';
}

function detectFrequency(line: string): MedicineDraftData['frequencyType'] {
  const low = line.toLowerCase();
  if (/\b(tds|tid|three\s*times|thrice|1-1-1)\b/.test(low)) return 'three_times_daily';
  if (/\b(bd|bid|twice|two\s*times|1-0-1)\b/.test(low)) return 'twice_daily';
  return 'once_daily';
}

function extractExplicitTimes(text: string): string[] {
  const matches: string[] = [];
  const re = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const rawH = Number(m[1]);
    const min = m[2] ? Number(m[2]) : 0;
    const ampm = m[3]?.toLowerCase();
    if (!m[2] && !ampm) continue; // avoid matching plain numbers like "5 mg" or "30 days"
    if (min < 0 || min > 59 || rawH > 23) continue;
    let h = rawH;
    if (ampm === 'pm' && h < 12) h += 12;
    if (ampm === 'am' && h === 12) h = 0;
    if (h >= 0 && h <= 23) {
      matches.push(`${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`);
    }
  }
  return [...new Set(matches)].sort();
}

function extractStrength(line: string): { strength: string; strengthUnknown: boolean } {
  const m = line.match(/\b(\d+(?:\.\d+)?)\s*(mg|mcg|g|gm|ml|iu)\b/i);
  if (m) return { strength: `${m[1]} ${m[2].toLowerCase()}`, strengthUnknown: false };
  return { strength: "Don't know", strengthUnknown: true };
}

function cleanMedicineNameFromLine(line: string): string {
  return line
    .replace(/^(?:add|create|take|log|rx|tab\.?|cap\.?|syp\.?|inj\.?|tablet|capsule|syrup|injection)\s+/i, '')
    .replace(/\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|gm|ml|iu)\b/gi, '')
    .replace(/\b(?:od|bd|tds|tid|bid|1-0-1|1-1-1|1-0-0|0-0-1)\b/gi, '')
    .replace(/\b(?:before|after)\s+(?:food|meal|breakfast|lunch|dinner)\b/gi, '')
    .replace(/\b(?:once|twice|thrice|daily|every\s+day|for\s+\d+\s+days?)\b/gi, '')
    .replace(/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/gi, '')
    .replace(/[-–—,:;|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseMedicineLine(
  line: string,
  source: 'voice' | 'scan' | 'chat',
  today: string,
  sharedDoctor = ''
): PendingDraft | null {
  const cleaned = cleanMedicineNameFromLine(line);
  if (!cleaned || cleaned.length < 2) return null;
  const form = detectForm(line);
  const { strength, strengthUnknown } = extractStrength(line);
  const frequencyType = detectFrequency(line);
  const foodInstruction = detectFood(line);
  const reminderTimes = extractExplicitTimes(line);
  const daysMatch = line.match(/\bfor\s+(\d{1,3})\s+days?\b/i);
  const durationDays = daysMatch ? Math.max(1, Math.min(180, Number(daysMatch[1]))) : 30;
  const endDate = addDays(today, durationDays - 1);

  return {
    id: nextDraftId(),
    kind: 'medicine',
    status: 'pending',
    source,
    warnings: reminderTimes.length === 0 ? ['missing_time'] : undefined,
    medicine: {
      medicineName: cleaned.slice(0, 80),
      strength,
      strengthUnknown,
      form,
      quantityValue: '1',
      quantityUnit: defaultUnitForForm(form),
      foodInstruction,
      frequencyType,
      reminderTimes,
      routeOfAdministration: form === 'Injection' ? 'injection' : form === 'Drops' ? 'eye_ear_nose_drops' : 'by_mouth',
      startDate: today,
      endDate,
      doctorName: sharedDoctor,
      notes: '',
      forMemberType: 'self',
    },
  };
}

/**
 * Parses a pharmacy bill / prescription OCR block OR a user's voice/text request
 * into one or more pending drafts that MUST be reviewed & confirmed by the user before saving.
 */
export function parseTextToDrafts(
  rawText: string,
  source: 'voice' | 'scan' | 'chat',
  today = getTodayIstDate()
): PendingDraft[] {
  const text = rawText.trim();
  if (!text) return [];
  const low = text.toLowerCase();

  // Extract doctor name if mentioned
  const docMatch = text.match(/\bdr\.?\s+([a-z]+(?:\s+[a-z]+)?)/i);
  const sharedDoctor = docMatch ? docMatch[1].trim() : '';

  // 1. Scanned Pharmacy Bill / Prescription: parse each medicine-like line
  if (source === 'scan') {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 3);
    const medDrafts: PendingDraft[] = [];
    for (const line of lines) {
      if (/\b(total|subtotal|gst|tax|invoice|bill\s*no|date|amount|rs\.?|inr|thank\s*you|pharmacy|address|phone)\b/i.test(line)) {
        continue;
      }
      const looksLikeMed =
        /\b(tab|cap|syp|inj|drops|mg|mcg|ml|iu|1-0-1|1-1-1|od|bd|tds|daily|acid|calcium|iron|vitamin|progesterone|folic)\b/i.test(
          line
        );
      if (looksLikeMed) {
        const d = parseMedicineLine(line, 'scan', today, sharedDoctor);
        if (d) medDrafts.push(d);
      }
    }
    if (medDrafts.length > 0) return medDrafts;
    // Fallback: offer the scanned text as a Care Note for Doctor / General review
    return [
      {
        id: nextDraftId(),
        kind: 'note',
        status: 'pending',
        source: 'scan',
        note: {
          category: 'doctor_visit',
          date: today,
          moodTag: '',
          title: 'Scanned Note / Document',
          content: text.slice(0, 1500),
        },
      },
    ];
  }

  // 2. Chat / Voice explicit Action Intent detection
  const wantsAdd = /\b(add|log|save|create|record|schedule|remind|note|jodo|likho|entry)\b/i.test(low);
  if (!wantsAdd && source === 'chat') {
    return [];
  }

  // Period intent
  if (/\b(period|periods|menstrual|bleeding|cramps|mahavari|paali)\b/i.test(low) && !/\bnote\b/i.test(low)) {
    const flowIntensity = /\bheavy\b/i.test(low)
      ? 'heavy'
      : /\b(medium|moderate)\b/i.test(low)
        ? 'medium'
        : /\b(low|light|spotting)\b/i.test(low)
          ? 'low'
          : '';
    const symptoms: string[] = [];
    if (/\bcramp/i.test(low)) symptoms.push('cramps');
    if (/\bback/i.test(low)) symptoms.push('backache');
    if (/\bbloat/i.test(low)) symptoms.push('bloating');
    if (/\bheadache/i.test(low)) symptoms.push('headache');
    if (/\b(tired|fatigue)/i.test(low)) symptoms.push('fatigue');
    if (/\bmood/i.test(low)) symptoms.push('mood_swings');
    if (/\bnausea/i.test(low)) symptoms.push('nausea');
    const dateMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    return [
      {
        id: nextDraftId(),
        kind: 'period',
        status: 'pending',
        source,
        period: {
          startDate: dateMatch ? dateMatch[1] : today,
          endDate: '',
          flowIntensity,
          symptoms,
          notes: text,
        },
      },
    ];
  }

  // Health Vitals intent
  const weightMatch = text.match(/\b(\d{2,3}(?:\.\d+)?)\s*kg\b/i);
  const bpMatch = text.match(/\b(\d{2,3}\s*\/\s*\d{2,3})\b/);
  const sugarMatch = text.match(/\bsugar\s*(?:is|:|=)?\s*(\d{2,3})\b/i);
  if (weightMatch || bpMatch || sugarMatch) {
    return [
      {
        id: nextDraftId(),
        kind: 'health',
        status: 'pending',
        source,
        health: {
          date: today,
          weightKg: weightMatch ? weightMatch[1] : '',
          bloodPressure: bpMatch ? bpMatch[1].replace(/\s+/g, '') : '',
          bloodSugar: sugarMatch ? sugarMatch[1] : '',
          notes: text,
        },
      },
    ];
  }

  // Appointment intent (skip if explicitly framed as a note for doctor's next visit)
  if ((/\b(appointment|checkup)\b/i.test(low) || (/\bvisit\b/i.test(low) && !/\bnote\b/i.test(low))) && sharedDoctor) {
    const dateMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    const times = extractExplicitTimes(text);
    return [
      {
        id: nextDraftId(),
        kind: 'appointment',
        status: 'pending',
        source,
        appointment: {
          appointmentType: 'Gynecologist',
          doctorName: sharedDoctor,
          clinicOrHospital: '',
          appointmentDate: dateMatch ? dateMatch[1] : today,
          appointmentTime: times[0] || '10:30',
          purpose: '',
          notes: text,
        },
      },
    ];
  }

  // Note intent
  if (/\b(note|mood|feel|feeling|doctor\s*visit|next\s*visit|question)\b/i.test(low)) {
    const category = /\b(doctor|dr|visit|ask|question)\b/i.test(low)
      ? 'doctor_visit'
      : /\b(period|cramp|bleed)\b/i.test(low)
        ? 'period'
        : /\b(mood|feel|feeling|calm|happy|tired|anxious|irritable|emotional)\b/i.test(low)
          ? 'mood'
          : 'general';
    const moodMatch = low.match(/\b(calm|happy|tired|anxious|irritable|emotional)\b/);
    const cleanedNote = text.replace(/^(?:add|save|create|write)\s+(?:a\s+)?note(?:\s+(?:for|about))?\s*:?\s*/i, '').trim();
    return [
      {
        id: nextDraftId(),
        kind: 'note',
        status: 'pending',
        source,
        note: {
          category,
          date: today,
          moodTag: moodMatch ? moodMatch[1] : '',
          title: '',
          content: cleanedNote || text,
        },
      },
    ];
  }

  // Medicine intent
  if (/\b(med|medicine|tablet|capsule|syrup|injection|pill|dawai|mg|mcg)\b/i.test(low)) {
    const medDraft = parseMedicineLine(text, source, today, sharedDoctor);
    if (medDraft) return [medDraft];
  }

  // Fallback for voice dictation when intent isn't medicine/period: offer as a Care Note draft
  if (source === 'voice') {
    return [
      {
        id: nextDraftId(),
        kind: 'note',
        status: 'pending',
        source: 'voice',
        note: {
          category: 'general',
          date: today,
          moodTag: '',
          title: '',
          content: text,
        },
      },
    ];
  }

  return [];
}
