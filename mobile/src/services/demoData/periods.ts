import { addDays } from '@shared/dateUtils';
import { apiRequest } from '../../api/client';
import type { DemoCtx } from './ctx';

/** Six logged periods (one irregular) ending 9 days ago, and the fertility profile. */
export async function addPeriodHistory(ctx: DemoCtx, profileNotes = 'Trying to conceive since last year'): Promise<void> {
  ctx.step('Period cycles');
  const cycles = [
    { length: 29, notes: 'Mild cramps on day 1', flow: 'medium', symptoms: ['cramps', 'fatigue'] },
    { length: 28, notes: '', flow: 'low', symptoms: ['bloating'] },
    { length: 34, notes: 'Late cycle after travel', irregular: true, flow: 'medium', symptoms: ['cramps', 'headache', 'mood_swings'] },
    { length: 27, notes: '', flow: 'medium', symptoms: ['cramps', 'backache'] },
    { length: 30, notes: 'Heavy flow on day 2', flow: 'heavy', symptoms: ['cramps', 'fatigue', 'backache'] },
    { length: 28, notes: '', flow: 'low', symptoms: ['bloating', 'nausea'] },
  ];
  let start = ctx.d(-9);
  const latestPeriod = start;
  for (let i = 0; i < cycles.length; i++) {
    await apiRequest('/fertility/cycles', {
      method: 'POST',
      body: {
        startDate: start,
        endDate: addDays(start, i % 2 === 0 ? 4 : 5),
        cycleLength: cycles[i].length,
        isIrregular: Boolean(cycles[i].irregular),
        flowIntensity: cycles[i].flow,
        symptoms: cycles[i].symptoms,
        notes: cycles[i].notes,
      },
      // Loaded a second time: the same periods are already logged and are refused as duplicates
    }).catch(() => undefined);
    start = addDays(start, -cycles[i].length);
  }
  await apiRequest('/fertility/profile', {
    method: 'PUT',
    body: {
      lmpDate: latestPeriod,
      avgCycleLength: 29,
      avgPeriodDuration: 5,
      irregularCycles: false,
      notes: profileNotes,
    },
  });
}
