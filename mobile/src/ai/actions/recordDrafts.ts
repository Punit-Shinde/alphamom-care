/**
 * Draft builders for one kind of record each. Each returns its cards when the message is about
 * that kind, or null so the next builder can try. The order they are tried in is in
 * draftParser.ts.
 */
import { addDays } from '@shared/dateUtils';
import { FAMILY_SHARING_ENABLED } from '../../config/features';
import { extractDate } from './dateParse';
import {
  APPT_DEV,
  APPT_RE,
  clip,
  DRAFT_LIMITS,
  hasAny,
  MED_DEV,
  MED_RE,
  nextDraftId,
  PERIOD_DEV,
  PERIOD_RE,
  POLITE,
  RELATIONS,
  VAX_GIVEN,
  VAX_RE,
  type DraftSource,
} from './draftCommon';
import { stripCommand } from './saveIntent';
import { extractExplicitTimes } from './medicineLine';
import type { PendingDraft } from './draftTypes';

/** What every builder needs to know about the message. */
export interface DraftContext {
  text: string;
  low: string;
  today: string;
  source: DraftSource;
  /** "Dr Mehta" named anywhere in the message */
  sharedDoctor: string;
  /** "note" said outright: the message is a note, not a period or a reading */
  explicitNote: boolean;
  isAppt: boolean;
  phoneM: RegExpMatchArray | null;
}


/** A child's vaccine given ("Aarav got BCG today", "mark penta 1 as given"). */
export function vaccineDraft({ text, low, today, source }: DraftContext): PendingDraft[] | null {
  if (!(VAX_RE.test(low) && (VAX_GIVEN.test(low) || /^mark\b/i.test(text.replace(POLITE, ''))))) return null;
  const stated = extractDate(text, today, 'past');
  return [
    {
      id: nextDraftId(),
      kind: 'vaccine',
      status: 'pending',
      source,
      asks: [{ key: 'vaxWhich' }, ...(stated ? [] : [{ key: 'date' as const }])],
      vaccine: { childId: '', childName: '', vaccineId: '', vaccineName: '', query: text.slice(0, 160), actualDate: stated ?? today },
    },
  ];
}

/**
 * A family member being cared for ("add my mother Sunita to family, 98xxxxxxxx"). [] when family
 * sharing is hidden (no card at all), null when the message is not about family.
 */
export function familyDraft({ text, low, source, isAppt, phoneM }: DraftContext): PendingDraft[] | null {
  const relation = RELATIONS.find(([re]) => re.test(low))?.[1] ?? '';
  const familyWord = /\b(family|parivar)\b|परिवार|कुटुंब/i.test(low);
  // Family sharing is hidden: don't turn "add my mother to family" into a note card
  if (!FAMILY_SHARING_ENABLED && familyWord && !isAppt && !MED_RE.test(low)) return [];
  if (!(FAMILY_SHARING_ENABLED && (familyWord || (relation && (phoneM || /\b(care for|look after|caring for)\b/i.test(low)))) && !isAppt && !MED_RE.test(low) && !hasAny(low, MED_DEV))) return null;
  const name = text
    .replace(POLITE, '')
    .replace(/^(?:add|save|create|new)\s+/i, '')
    .replace(phoneM?.[0] ?? '\u0000', ' ')
    .replace(/\b(?:my|a|an|new|the|as|to|in|into|family|member|members|profile|parivar|list|care|for|look|after|caring|mobile|phone|number|is|named|called|with)\b/gi, ' ')
    .replace(RELATIONS.find(([re]) => re.test(low))?.[0] ?? /\u0000/, ' ')
    .replace(/[,;:.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 3)
    .join(' ');
  return [
    {
      id: nextDraftId(),
      kind: 'family',
      status: 'pending',
      source,
      asks: [
        ...(name ? [] : [{ key: 'familyName' as const }]),
        ...(relation ? [] : [{ key: 'familyRelation' as const }]),
        ...(phoneM ? [] : [{ key: 'familyMobile' as const }]),
      ],
      family: { name: name.slice(0, 60), relationship: relation, mobile: phoneM ? phoneM[1].replace(/\s/g, '') : '' },
    },
  ];
}

/** A period started ("add a note about my period cramps" is a note, so the caller checks that first). */
export function periodDraft({ text, low, today, source }: DraftContext): PendingDraft[] {
  const statedStart = extractDate(text, today, 'past');
  const flowIntensity = /\bheavy\b|ज़्यादा|जास्त/i.test(low)
    ? 'heavy'
    : /\b(medium|moderate|normal)\b/i.test(low)
      ? 'medium'
      : /\b(low|light|spotting)\b|कम/i.test(low)
        ? 'low'
        : '';
  const symptoms: string[] = [];
  if (/\bcramp|ऐंठन|मरोड़/i.test(low)) symptoms.push('cramps');
  if (/\bback\s*(ache|pain)|backache|कमर दर्द|पाठदुखी/i.test(low)) symptoms.push('backache');
  if (/\bbloat/i.test(low)) symptoms.push('bloating');
  if (/\bheadache|सिरदर्द|डोकेदुखी/i.test(low)) symptoms.push('headache');
  if (/\b(tired|fatigue)|थकान|थकवा/i.test(low)) symptoms.push('fatigue');
  if (/\bmood/i.test(low)) symptoms.push('mood_swings');
  if (/\bnausea|मळमळ|जी मिचला/i.test(low)) symptoms.push('nausea');
  return [
    {
      id: nextDraftId(),
      kind: 'period',
      status: 'pending',
      source,
      asks: [...(statedStart ? [] : [{ key: 'date' as const }]), ...(flowIntensity ? [] : [{ key: 'periodFlow' as const }])],
      period: {
        startDate: statedStart ?? today,
        endDate: '',
        flowIntensity,
        symptoms,
        notes: clip(stripCommand(text), DRAFT_LIMITS.periodNotes),
      },
    },
  ];
}

/** A doctor's contact ("add doctor Dr Mehta, gynecologist, 98xxxxxxxx"). */
export function doctorDraft({ text, low, source, sharedDoctor, explicitNote }: DraftContext): PendingDraft[] | null {
  const phoneMatch = text.match(/(?:\+?91[\s-]?)?\b([6-9]\d{4}\s?\d{5})\b/);
  const doctorWord = /\b(?:doctor|dr\.?)(?=\s|$)|डॉक्टर/i.test(low);
  const doctorContact =
    doctorWord &&
    !APPT_RE.test(low) &&
    !hasAny(low, APPT_DEV) &&
    !explicitNote &&
    (Boolean(phoneMatch) ||
      /\b(contact|number|phone|mobile|whatsapp)\b|नंबर|संपर्क/i.test(low) ||
      /^(?:(?:please|pls)\s+)?(?:add|save)\s+(?:a\s+|new\s+|my\s+)?(?:doctor|dr\b)/i.test(text));
  if (!doctorContact) return null;
  const SPECIALTIES: [RegExp, string][] = [
    [/\b(gyn(?:a?e)?c(?:ologist)?|obgyn|ob-gyn|obstetrician)\b|गायन/i, 'Gynecologist'],
    [/\b(p(?:a)?ediatrician|child specialist|baby doctor)\b|बाल रोग/i, 'Pediatrician'],
    [/\b(general physician|gp|physician|family doctor)\b/i, 'General Physician'],
    [/\b(ivf|fertility|reproductive)\b/i, 'Fertility Specialist'],
    [/\b(dentist)\b/i, 'Dentist'],
    [/\b(dermatologist|skin)\b/i, 'Dermatologist'],
    [/\b(radiologist|sonologist)\b/i, 'Radiologist'],
  ];
  const specialty = SPECIALTIES.find(([re]) => re.test(text))?.[1] ?? '';
  const clinic = text.match(/\b(?:at|from)\s+([A-Za-z][A-Za-z .'&]{1,50}?(?:clinic|hospital|nursing home|centre|center|maternity))\b/i)?.[1]?.trim() ?? '';
  const name =
    sharedDoctor ||
    text
      .replace(POLITE, '')
      .replace(/^(?:add|save|create|new)\s+/i, '')
      .replace(/^(?:(?:a|my|new|the)\s+)*(?:doctor(?:'s)?|dr\.?)\s*(?:contact|number)?\s*/i, '')
      .split(/[,;]|\s+(?:at|from|phone|number|mobile|is)\s+|\d/i)[0]
      .replace(/\b(?:contact|number|phone|mobile)\b/gi, '')
      .trim();
  // "Dr Mehta gynecologist": the specialty is not part of the name
  const cleanName = SPECIALTIES.reduce((n, [re]) => n.replace(new RegExp(re.source, 'gi'), ''), name).replace(/\s+/g, ' ').trim();
  return [
    {
      id: nextDraftId(),
      kind: 'doctor',
      status: 'pending',
      source,
      warnings: cleanName ? undefined : ['missing_doctor'],
      asks: [...(specialty ? [] : [{ key: 'doctorSpecialty' as const }]), ...(phoneMatch ? [] : [{ key: 'doctorPhone' as const }])],
      doctor: {
        doctorName: cleanName.slice(0, 60),
        specialty,
        clinicOrHospital: clinic,
        phone: phoneMatch ? phoneMatch[1].replace(/\s/g, '') : '',
      },
    },
  ];
}

/** An appointment (not when it is framed as a note for the doctor's next visit). */
export function appointmentDraft({ text, low, today, source, sharedDoctor, explicitNote }: DraftContext): PendingDraft[] | null {
  if (!((APPT_RE.test(low) || hasAny(low, APPT_DEV) || (sharedDoctor && /\b(schedule|book)\b/i.test(low))) && !explicitNote)) return null;
  const times = extractExplicitTimes(text);
  const statedDate = extractDate(text, today, 'future');
  return [
    {
      id: nextDraftId(),
      kind: 'appointment',
      status: 'pending',
      source,
      warnings: [...(sharedDoctor ? [] : ['missing_doctor']), ...(times[0] ? [] : ['missing_time'])],
      asks: [
        ...(sharedDoctor ? [] : [{ key: 'apptDoctor' as const }]),
        ...(statedDate ? [] : [{ key: 'date' as const }]),
        ...(times[0] ? [] : [{ key: 'apptTime' as const }]),
      ],
      appointment: {
        appointmentType: 'Gynecologist',
        doctorName: sharedDoctor,
        clinicOrHospital: '',
        appointmentDate: statedDate ?? today,
        appointmentTime: times[0] || '',
        purpose: '',
        notes: clip(stripCommand(text), DRAFT_LIMITS.appointmentNotes),
      },
    },
  ];
}

/** Daily log: sleep hours, glasses of water, baby kicks. */
export function dailyLogDraft({ text, low, today, source, explicitNote }: DraftContext): PendingDraft[] | null {
  const sleepM =
    low.match(/\b(?:slept|sleep|sleeping|neend|zop)\b\D{0,15}?(\d{1,2}(?:\.\d)?)\s*(?:h|hr|hrs|hours?|ghante)?\b/) ??
    low.match(/\b(\d{1,2}(?:\.\d)?)\s*(?:h|hr|hrs|hours?|ghante)\s+(?:of\s+)?(?:sleep|neend)/) ??
    low.match(/(?:नींद|झोप)\D{0,10}?(\d{1,2}(?:\.\d)?)/) ??
    low.match(/(\d{1,2}(?:\.\d)?)\s*(?:घंटे|तास)\s*(?:की\s*)?(?:नींद|झोप)/);
  const waterM =
    low.match(/\b(\d{1,2})\s*(?:glass(?:es)?|gilas|glas)\b/) ??
    low.match(/\b(?:water|pani|paani)\b\D{0,12}?(\d{1,2})\b/) ??
    low.match(/(\d{1,2})\s*(?:गिलास|ग्लास)/) ??
    low.match(/(?:पानी|पाणी)\D{0,10}?(\d{1,2})/);
  const kicksM =
    low.match(/\b(\d{1,3})\s*(?:kicks?|movements?)\b/) ?? low.match(/\bkicked\s+(\d{1,3})\s*(?:times?|baar)\b/) ?? low.match(/\bkicks?\b\D{0,12}?(\d{1,3})\b/) ?? low.match(/(\d{1,3})\s*(?:किक)/);
  if (!((sleepM || waterM || kicksM) && !explicitNote)) return null;
  const statedDay = extractDate(text, today, 'past');
  return [
    {
      id: nextDraftId(),
      kind: 'dailyLog',
      status: 'pending',
      source,
      asks: statedDay || /\blast night\b|कल रात|काल रात्री/i.test(low) ? [] : [{ key: 'date' }],
      dailyLog: {
        date: statedDay ?? (/\blast night\b|कल रात|काल रात्री/i.test(low) ? addDays(today, -1) : today),
        sleepHours: sleepM ? sleepM[1] : '',
        waterGlasses: waterM ? waterM[1] : '',
        kickCount: kicksM ? kicksM[1] : '',
      },
    },
  ];
}

/** Vitals: weight, blood pressure, sugar (tried after appointments, whose text can hold numbers that look like readings). */
export function healthDraft({ text, today, source, explicitNote }: DraftContext): PendingDraft[] | null {
  const weightMatch =
    text.match(/\b(\d{2,3}(?:\.\d+)?)\s*(?:kg|kgs|kilo|kilos)\b/i) ?? text.match(/(\d{2,3}(?:\.\d+)?)\s*(?:किलो|किग्रा|केजी)/);
  // A bare NN/NN is often a date ("on 12/12"): blood pressure needs its keyword and a believable range
  const bpRaw =
    text.match(/(?:\bbp\b|blood\s*pressure|बीपी|ब्लड प्रेशर|रक्तदाब)\s*(?:is|was|of|:|=|-)?\s*(\d{2,3})\s*\/\s*(\d{2,3})\b/i) ??
    text.match(/\b(\d{2,3})\s*\/\s*(\d{2,3})\s*(?:bp\b|mm\s*hg|mmhg)/i);
  const bpMatch = bpRaw && +bpRaw[1] >= 70 && +bpRaw[1] <= 250 && +bpRaw[2] >= 40 && +bpRaw[2] <= 150 ? bpRaw : null;
  const sugarMatch = text.match(/\b(?:sugar|glucose|शुगर)\s*(?:level)?\s*(?:is|was|:|=|of)?\s*(\d{2,3})\b/i);
  if (!((weightMatch || bpMatch || sugarMatch) && !explicitNote)) return null;
  const statedReading = extractDate(text, today, 'past');
  return [
    {
      id: nextDraftId(),
      kind: 'health',
      status: 'pending',
      source,
      asks: statedReading ? [] : [{ key: 'date' }],
      health: {
        date: statedReading ?? today,
        weightKg: weightMatch ? weightMatch[1] : '',
        bloodPressure: bpMatch ? `${bpMatch[1]}/${bpMatch[2]}` : '',
        bloodSugar: sugarMatch ? sugarMatch[1] : '',
        notes: clip(stripCommand(text), DRAFT_LIMITS.healthNotes),
      },
    },
  ];
}

/** A note, and anything else she explicitly asked to save. [] when there is nothing to keep yet. */
export function noteDraft({ text, low, today, source }: DraftContext, isNote: boolean): PendingDraft[] {
  const category = /\b(doctor|dr|visit|ask|question)\b|डॉक्टर/i.test(low)
    ? 'doctor_visit'
    : PERIOD_RE.test(low) || /\b(cramp|bleed|spotting)\b/i.test(low) || hasAny(low, PERIOD_DEV)
      ? 'period'
      : /\b(mood|feel|feeling|felt|calm|happy|tired|anxious|irritable|emotional)\b/i.test(low)
        ? 'mood'
        : 'general';
  const moodMatch = low.match(/\b(calm|happy|tired|anxious|irritable|emotional)\b/);
  // "add", "save", "note" alone: nothing to save yet, so no card; Alphi asks what to add
  const stripped = stripCommand(text);
  if (!stripped || /^(?:it|this|that|something|anything|please|a|an|the|new|medicine|note|appointment|entry|record)[.!]*$/i.test(stripped)) return [];
  const content = stripped;
  if (!isNote && content.length < 3) return [];
  return [
    {
      id: nextDraftId(),
      kind: 'note',
      status: 'pending',
      source,
      note: {
        category,
        date: extractDate(text, today, 'past') ?? today,
        moodTag: moodMatch ? moodMatch[1] : '',
        title: '',
        content: clip(content, DRAFT_LIMITS.noteContent),
      },
    },
  ];
}
