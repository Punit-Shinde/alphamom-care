import { ai } from '../../ai/i18n';
import type { Insights } from '../../ai/insights';
import { t, type Language } from '../../i18n/translations';

/** Plain-text summary of the selected range, for sharing with a doctor (WhatsApp, email, print). */
export function buildDoctorSummary(
  lang: Language,
  data: Insights,
  formatDate: (d: string) => string
): string {
  const lines: string[] = [];
  const add = (s: string) => lines.push(s);
  const section = (title: string) => {
    if (lines.length) add('');
    add(`*${title}*`);
  };

  add(`*${ai(lang, 'summaryTitle')}*`);
  add(ai(lang, 'summaryRange', { from: formatDate(data.rangeFrom), to: formatDate(data.today) }));

  const preg: any = data.pregnancy;
  if (preg?.hasActivePregnancy) {
    section(ai(lang, 'pregnancyCardTitle'));
    add(`${ai(lang, 'weekDay', { w: preg.gestationalWeek, d: preg.gestationalDay })} • ${ai(lang, 'trimester', { n: preg.trimester })}`);
    add(`EDD: ${formatDate(preg.estimatedDueDate)}`);
    const g = data.vitals.pregnancyGain;
    if (g) add(`${ai(lang, 'pregGainTitle')}: ${ai(lang, 'gainDetail', { g: `${g.gainKg > 0 ? '+' : ''}${g.gainKg}`, w: g.week, lo: g.low, hi: g.high })}`);
  }

  const v = data.vitals;
  if (v.hasAny) {
    section(ai(lang, 'vitalsCardTitle'));
    if (v.weight.length) add(`${ai(lang, 'weightKg')}: ${v.weight.map((p) => p.value).join(', ')}`);
    if (v.systolic.length) {
      add(`${ai(lang, 'bpLabel')}: ${v.systolic.map((p, i) => `${p.value}/${v.diastolic[i]?.value ?? '?'}`).join(', ')}`);
      if (v.highBpReadings) add(v.highBpReadings === 1 ? t(lang, 'insBpHighOne') : ai(lang, 'bpHighN', { n: v.highBpReadings }));
    }
    if (v.sugar.length) add(`${ai(lang, 'sugarLabel')}: ${v.sugar.map((p) => p.value).join(', ')}`);
  }

  const c = data.cycle as any;
  if (c?.lastPeriodStart) {
    section(ai(lang, 'cycleCardTitle'));
    add(`${ai(lang, 'lastPeriod')}: ${formatDate(c.lastPeriodStart)}`);
    if (c.cycleLengthDays) add(`${ai(lang, 'avgCycle')}: ${c.cycleLengthDays.avg} ${ai(lang, 'daysUnit')}`);
  }

  const a = data.adherence30;
  if (a.overall.adherencePercent != null) {
    section(ai(lang, 'medsCardTitle'));
    add(`${ai(lang, 'adherenceWord')}: ${a.overall.adherencePercent}% (${ai(lang, 'taken')} ${a.overall.taken}, ${ai(lang, 'skipped')} ${a.overall.skipped}, ${ai(lang, 'missed')} ${a.overall.missed})`);
    for (const m of a.medications) add(`• ${m.name}: ${m.adherencePercent ?? '—'}%`);
  }

  if (data.mood.moodTotal > 0) {
    section(ai(lang, 'moodCardTitle'));
    add(data.mood.moods.map((m) => `${t(lang, (`mood_${m.key}`) as any) || m.key} ${m.count}`).join(', '));
  }
  if (data.mood.symptoms.length > 0) {
    add(`${data.mood.cyclesCounted === 1 ? t(lang, 'insSymptomsOneCycle') : ai(lang, 'periodSymptomsTitle', { n: data.mood.cyclesCounted })}: ${data.mood.symptoms.map((s) => t(lang, (`symp_${s.key}`) as any) || s.key).join(', ')}`);
  }

  const d = data.dailyLog;
  if (d.avgSleep != null || d.avgWater != null || d.avgKicks != null) {
    section(ai(lang, 'dailyCardTitle'));
    if (d.avgSleep != null) add(`${ai(lang, 'sleepWord')}: ${ai(lang, 'avgWord', { v: d.avgSleep })}`);
    if (d.avgWater != null) add(`${ai(lang, 'waterWord')}: ${ai(lang, 'avgWord', { v: d.avgWater })}`);
    if (d.avgKicks != null) add(`${ai(lang, 'kicksWord')}: ${ai(lang, 'avgWord', { v: d.avgKicks })}`);
  }

  if (data.treatments.length > 0) {
    section(ai(lang, 'treatCardTitle'));
    for (const tr of data.treatments.slice(0, 4)) {
      add(`• ${tr.kind.toUpperCase()} ${tr.start ? formatDate(tr.start) : ''}: ${tr.result || ai(lang, 'resultPending')}`);
    }
  }

  if (data.next30.length > 0) {
    section(ai(lang, 'next30Title'));
    for (const it of data.next30.slice(0, 20)) {
      add(`• ${formatDate(it.date)}: ${ai(lang, `kind_${it.kind}`)} ${it.kind === 'appointment' ? `Dr. ${it.title}` : it.title}`);
    }
  }

  add('');
  add(ai(lang, 'estimatesNote'));
  return lines.join('\n');
}
