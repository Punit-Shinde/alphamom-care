/** A change to something already saved: a medicine's times, food or end date, an appointment's date or time, a doctor's phone. */
import { extractDate } from './dateParse';
import { nextDraftId, POLITE } from './draftCommon';
import { EDIT_ANYWHERE, EDIT_START } from './saveIntent';
import { cleanMedicineNameFromLine, detectFood, extractDurationDays, extractExplicitTimes, slotTimes } from './medicineLine';
import type { DraftContext } from './recordDrafts';
import type { PendingDraft } from './draftTypes';

export function editDraft(ctx: DraftContext, target: 'medicine' | 'appointment' | 'doctor'): PendingDraft[] {
  const { text, low, today, source, sharedDoctor, phoneM } = ctx;
    const changes: Partial<Record<'times' | 'food' | 'endDate' | 'date' | 'time' | 'phone', string>> = {};
    let query = '';
    if (target === 'medicine') {
      const times = extractExplicitTimes(text).length ? extractExplicitTimes(text) : slotTimes(text);
      if (times.length) changes.times = times.join(',');
      const food = detectFood(text);
      if (food !== 'no_instruction') changes.food = food;
      const until = /\b(?:till|until|upto|up to|end(?:s|ing)?(?: on)?)\b/i.test(low) ? extractDate(text, today, 'future') : null;
      const days = extractDurationDays(text);
      if (until) changes.endDate = until;
      else if (days) changes.endDate = `+${days}`;
      query = cleanMedicineNameFromLine(
        text
          .replace(POLITE, '')
          .replace(EDIT_START, ' ')
          .replace(EDIT_ANYWHERE, ' ')
          .replace(/^(?:make|set|extend)\b/i, ' ')
          .replace(/\b(?:end|ends|ending|on)\b/gi, ' ')
          .replace(/\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/gi, ' ')
          .replace(/\b(?:the|my|of|for|to|time|times|timing|timings|reminder|reminders|alarm|schedule|dose|course|end date|from|till|until|upto|ka|ki|ke|baje)\b|टाइम|का|की/gi, ' ')
      );
    } else if (target === 'appointment') {
      const d = extractDate(text, today, 'future');
      const tm = extractExplicitTimes(text)[0];
      if (d) changes.date = d;
      if (tm) changes.time = tm;
      query = sharedDoctor;
    } else {
      if (phoneM) changes.phone = phoneM[1].replace(/\s/g, '');
      query = sharedDoctor;
    }
    const hasChange = Object.keys(changes).length > 0;
    return [
      {
        id: nextDraftId(),
        kind: 'edit',
        status: 'pending',
        source,
        asks: [{ key: 'editWhich' }, ...(hasChange ? [] : [{ key: 'editField' as const }, { key: 'editValue' as const }])],
        edit: { target, query: query.slice(0, 80), recordId: '', recordLabel: '', recordStart: '', changes, pendingField: '' },
      },
    ];
}
