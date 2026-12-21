/**
 * Extra Health Insights: vitals and growth trends, dose timing, mood and symptoms,
 * IVF/IUI history, the next 30 days, and the daily sleep/water/kick log.
 * Pure functions of the snapshot, like healthTools, so they can be tested without React Native.
 */
import { addDays, diffDays } from '@shared/dateUtils';
import type { HealthSnapshot } from './tools/healthTools';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isIso = (v: unknown): v is string => typeof v === 'string' && ISO.test(v);
const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
};
const round1 = (n: number) => Math.round(n * 10) / 10;
/** "Influenza Dose 1": the name with its dose, as healthTools (Child Vaccines card) writes it */
const vaccineLabel = (v: any) => {
  const name = str(v?.vaccineName).trim();
  const dose = str(v?.doseNumber).trim();
  return dose && !name.toLowerCase().includes(dose.toLowerCase()) ? `${name} ${dose}` : name;
};

export interface Point {
  date: string;
  value: number;
}

const activePregnancy = (s: HealthSnapshot) =>
  s.pregnancies.find((p) => (p?.isActive === true || p?.isActive === 1) && isIso(p?.lmpDate)) ?? null;

/** Health Vitals plus the ones kept inside pregnancies, oldest first, within the range. */
function allVitals(s: HealthSnapshot, from: string, today: string) {
  const nested = s.pregnancies.flatMap((p) => (Array.isArray(p?.motherHealthRecords) ? p.motherHealthRecords : []));
  const seen = new Set<string>();
  return [...s.motherHealthRecords, ...nested]
    .filter((r) => isIso(r?.date) && r.date >= from && r.date <= today)
    .filter((r) => {
      const key = r?.id ? String(r.id) : `${r.date}|${r.weightKg}|${r.bloodPressure}|${r.bloodSugar}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

// 1. Vitals ------------------------------------------------------------------------------

/**
 * Expected total pregnancy weight gain (kg) by week, for a normal starting weight:
 * 0.5–2 kg by week 13, then about 0.35–0.5 kg a week. An estimate, shown as a band only.
 */
export function expectedGainRange(week: number): { low: number; high: number } {
  if (week <= 13) return { low: round1((0.5 * week) / 13), high: round1((2 * week) / 13) };
  return { low: round1(0.5 + (week - 13) * 0.35), high: round1(2 + (week - 13) * 0.5) };
}

export function getVitalsTrends(s: HealthSnapshot, rangeFrom: string, today: string) {
  const rows = allVitals(s, rangeFrom, today);
  const weight: Point[] = [];
  const systolic: Point[] = [];
  const diastolic: Point[] = [];
  const sugar: Point[] = [];
  for (const r of rows) {
    const w = num(r.weightKg);
    if (w && w < 300) weight.push({ date: r.date, value: w });
    const bp = str(r.bloodPressure).match(/(\d{2,3})\s*\/\s*(\d{2,3})/);
    if (bp) {
      systolic.push({ date: r.date, value: Number(bp[1]) });
      diastolic.push({ date: r.date, value: Number(bp[2]) });
    }
    const sg = num(str(r.bloodSugar).replace(/[^\d.]/g, ''));
    if (sg && sg < 700) sugar.push({ date: r.date, value: sg });
  }

  // Pregnancy weight gain against the expected band, from the first weight logged in this pregnancy
  let pregnancyGain: null | {
    week: number;
    gainKg: number;
    low: number;
    high: number;
    status: 'below' | 'within' | 'above';
    /** day: days since LMP, so points sit at their real place on the chart */
    points: { week: number; day: number; date: string; gain: number; low: number; high: number }[];
  } = null;
  const preg = activePregnancy(s);
  if (preg) {
    const pregWeights = allVitals(s, preg.lmpDate, today)
      .map((r) => ({ date: r.date as string, kg: num(r.weightKg) }))
      .filter((w): w is { date: string; kg: number } => w.kg != null);
    if (pregWeights.length >= 2) {
      const base = pregWeights[0].kg;
      const points = pregWeights.map((w) => {
        const day = Math.max(0, diffDays(preg.lmpDate, w.date));
        const week = Math.max(1, Math.floor(day / 7) + 1);
        const band = expectedGainRange(week);
        return { week, day, date: w.date, gain: round1(w.kg - base), low: band.low, high: band.high };
      });
      const last = points[points.length - 1];
      pregnancyGain = {
        week: last.week,
        gainKg: last.gain,
        low: last.low,
        high: last.high,
        status: last.gain < last.low ? 'below' : last.gain > last.high ? 'above' : 'within',
        points,
      };
    }
  }

  const latestBp =
    systolic.length > 0
      ? {
          date: systolic[systolic.length - 1].date,
          sys: systolic[systolic.length - 1].value,
          dia: diastolic[diastolic.length - 1].value,
        }
      : null;
  const highBpReadings = systolic.filter((p, i) => p.value >= 140 || (diastolic[i]?.value ?? 0) >= 90).length;

  return {
    weight,
    systolic,
    diastolic,
    sugar,
    latestBp,
    highBpReadings,
    pregnancyGain,
    hasAny: weight.length + systolic.length + sugar.length > 0,
  };
}

// 2. Child growth ------------------------------------------------------------------------

export function getChildGrowth(s: HealthSnapshot) {
  return s.children
    .map((c) => {
      const recs = s.growthRecords
        .filter((g) => g?.childId === c.id && isIso(g?.recordedDate))
        .sort((a, b) => a.recordedDate.localeCompare(b.recordedDate));
      const ageMonths = (d: string) => (isIso(c.dob) ? Math.max(0, round1(diffDays(c.dob, d) / 30.44)) : null);
      const weight = recs
        .map((g) => ({ date: g.recordedDate as string, value: num(g.weightKg), age: ageMonths(g.recordedDate) }))
        .filter((p): p is { date: string; value: number; age: number | null } => p.value != null);
      const height = recs
        .map((g) => ({ date: g.recordedDate as string, value: num(g.heightCm), age: ageMonths(g.recordedDate) }))
        .filter((p): p is { date: string; value: number; age: number | null } => p.value != null);
      return { id: str(c.id), name: str(c.name), weight, height };
    })
    .filter((c) => c.weight.length + c.height.length > 0);
}

// 3. Dose timing --------------------------------------------------------------------------

export type DaySlot = 'morning' | 'afternoon' | 'evening' | 'night';

export function slotOf(time: string): DaySlot {
  const h = Number(str(time).slice(0, 2));
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  if (h < 20) return 'evening';
  return 'night';
}

export function getDoseTiming(s: HealthSnapshot, rangeFrom: string, today: string) {
  const live = new Set(s.medicines.map((m) => m.id));
  const slots: Record<DaySlot, { taken: number; missed: number; skipped: number }> = {
    morning: { taken: 0, missed: 0, skipped: 0 },
    afternoon: { taken: 0, missed: 0, skipped: 0 },
    evening: { taken: 0, missed: 0, skipped: 0 },
    night: { taken: 0, missed: 0, skipped: 0 },
  };
  const delays: number[] = [];
  for (const d of s.medicineDoses) {
    if (!isIso(d?.scheduledDate) || d.scheduledDate < rangeFrom || d.scheduledDate > today) continue;
    if (!live.has(d.medicineId) || !/^\d{2}:\d{2}/.test(str(d.scheduledTime))) continue;
    const slot = slots[slotOf(d.scheduledTime)];
    if (d.status === 'taken') {
      slot.taken++;
      const at = Date.parse(str(d.actionAt));
      const due = Date.parse(`${d.scheduledDate}T${str(d.scheduledTime).slice(0, 5)}:00+05:30`);
      // Only plausible delays: taken up to 12 hours after the reminder
      if (Number.isFinite(at) && Number.isFinite(due)) {
        const mins = (at - due) / 60_000;
        if (mins >= -60 && mins <= 720) delays.push(Math.max(0, mins));
      }
    } else if (d.status === 'missed') slot.missed++;
    else if (d.status === 'skipped') slot.skipped++;
  }
  const rows = (Object.keys(slots) as DaySlot[]).map((k) => {
    const v = slots[k];
    const total = v.taken + v.missed + v.skipped;
    return { slot: k, ...v, total, takenPercent: total ? Math.round((v.taken / total) * 100) : null };
  });
  const withDoses = rows.filter((r) => r.total > 0);
  const worst = withDoses.length > 1 ? [...withDoses].sort((a, b) => (a.takenPercent ?? 100) - (b.takenPercent ?? 100))[0] : null;
  const sorted = [...delays].sort((a, b) => a - b);
  const median = sorted.length ? Math.round(sorted[Math.floor(sorted.length / 2)]) : null;
  return {
    rows,
    worstSlot: worst && (worst.takenPercent ?? 100) < 100 ? worst.slot : null,
    medianDelayMin: median,
    hasAny: withDoses.length > 0,
  };
}

// 4. Mood and symptoms ---------------------------------------------------------------------

export function getMoodAndSymptoms(s: HealthSnapshot, rangeFrom: string, today: string) {
  const moodCounts = new Map<string, number>();
  for (const n of s.careNotes) {
    const tag = str(n?.moodTag).trim();
    if (!tag || !isIso(n?.date) || n.date < rangeFrom || n.date > today) continue;
    moodCounts.set(tag, (moodCounts.get(tag) ?? 0) + 1);
  }
  // Period symptoms: last 6 cycles, whatever the range, since cycles are monthly
  const symptomCounts = new Map<string, number>();
  const cycles = s.periodCycles
    .filter((c) => isIso(c?.startDate) && c.startDate <= today)
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
    .slice(0, 6);
  for (const c of cycles) {
    for (const sym of Array.isArray(c?.symptoms) ? c.symptoms : []) {
      const key = str(sym).trim();
      if (key) symptomCounts.set(key, (symptomCounts.get(key) ?? 0) + 1);
    }
  }
  const toList = (m: Map<string, number>) =>
    [...m.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
  return {
    moods: toList(moodCounts),
    moodTotal: [...moodCounts.values()].reduce((a, b) => a + b, 0),
    symptoms: toList(symptomCounts).slice(0, 6),
    cyclesCounted: cycles.length,
  };
}

// 5. IVF / IUI ----------------------------------------------------------------------------

export function getTreatmentTimeline(s: HealthSnapshot) {
  const ivf = s.ivfCycles.map((c) => ({
    id: str(c.id),
    kind: 'ivf' as const,
    clinic: str(c.clinicName),
    start: [c.stimulationStartDate, c.startDate, c.eggRetrievalDate, c.embryoTransferDate].find(isIso) ?? null,
    keyDate: isIso(c.embryoTransferDate) ? c.embryoTransferDate : isIso(c.eggRetrievalDate) ? c.eggRetrievalDate : null,
    resultDate: isIso(c.betaHcgDate) ? c.betaHcgDate : null,
    result: str(c.betaHcgResult).trim(),
    status: str(c.status),
  }));
  const iui = s.iuiCycles.map((c) => ({
    id: str(c.id),
    kind: 'iui' as const,
    clinic: str(c.clinicName),
    start: [c.startDate, c.iuiProcedureDate].find(isIso) ?? null,
    keyDate: isIso(c.iuiProcedureDate) ? c.iuiProcedureDate : null,
    resultDate: isIso(c.pregnancyTestDate) ? c.pregnancyTestDate : null,
    result: str(c.pregnancyTestResult).trim(),
    status: str(c.status),
  }));
  return [...ivf, ...iui].sort((a, b) => str(b.start).localeCompare(str(a.start))).slice(0, 8);
}

// 6. Next 30 days ---------------------------------------------------------------------------

export type UpcomingItem = {
  date: string;
  kind: 'appointment' | 'vaccine' | 'courseEnd';
  title: string;
  sub: string;
  /** Whose item it is, for the filter chips: 'mom', 'meds', or a child's id */
  owner: string;
  /** The child's name when owner is a child's id */
  ownerName?: string;
};

export function getNext30Days(s: HealthSnapshot, today: string): UpcomingItem[] {
  const until = addDays(today, 30);
  const items: UpcomingItem[] = [];
  const childName = new Map(s.children.map((c) => [c.id, str(c.name)]));
  for (const a of s.appointments) {
    if (!isIso(a?.appointmentDate) || a.appointmentDate < today || a.appointmentDate > until) continue;
    if (a.status && a.status !== 'scheduled') continue;
    const kid = a.childId && childName.has(a.childId) ? String(a.childId) : '';
    const sub = [kid ? childName.get(kid) : '', str(a.purpose || a.appointmentType)].filter(Boolean).join(' • ');
    items.push({ date: a.appointmentDate, kind: 'appointment', title: str(a.doctorName), sub, owner: kid || 'mom', ownerName: kid ? childName.get(kid) : undefined });
  }
  for (const v of s.vaccineRecords) {
    if (isIso(v?.actualDate) || !isIso(v?.recommendedDate)) continue;
    if (v.recommendedDate < today || v.recommendedDate > until) continue;
    // A vaccine whose child was deleted has nobody to show it for
    if (!childName.has(v.childId)) continue;
    // Named with its dose, as on the Child Vaccines card
    items.push({ date: v.recommendedDate, kind: 'vaccine', title: vaccineLabel(v), sub: childName.get(v.childId) ?? '', owner: String(v.childId), ownerName: childName.get(v.childId) });
  }
  for (const m of s.medicines) {
    if (m?.status !== 'active' || !isIso(m?.endDate) || m.endDate < today || m.endDate > until) continue;
    items.push({ date: m.endDate, kind: 'courseEnd', title: str(m.medicineName), sub: '', owner: 'meds' });
  }
  // Callers cap the list after any filtering, so a filter never hides items cut by the cap
  return items.sort((a, b) => a.date.localeCompare(b.date));
}

// 7. Daily log (sleep, water, kicks) ----------------------------------------------------------

export function getDailyLogTrends(s: HealthSnapshot, rangeFrom: string, today: string) {
  const days = Math.max(1, diffDays(rangeFrom, today) + 1);
  const byDate = new Map(s.dailyLogs.filter((l) => isIso(l?.date)).map((l) => [l.date as string, l]));
  const series = (key: 'sleepHours' | 'waterGlasses' | 'kickCount') => {
    const out: Point[] = [];
    for (let i = 0; i < days; i++) {
      const date = addDays(rangeFrom, i);
      const v = Number(byDate.get(date)?.[key]);
      if (Number.isFinite(v) && v > 0) out.push({ date, value: v });
    }
    return out;
  };
  const avg = (p: Point[]) => (p.length ? round1(p.reduce((a, b) => a + b.value, 0) / p.length) : null);
  const sleep = series('sleepHours');
  const water = series('waterGlasses');
  const kicks = series('kickCount');
  return {
    today: byDate.get(today) ?? null,
    sleep,
    water,
    kicks,
    avgSleep: avg(sleep),
    avgWater: avg(water),
    avgKicks: avg(kicks),
  };
}

/** Start date of the selected range: a number of days back, or the start of the active pregnancy. */
export function rangeStart(s: HealthSnapshot, range: '7' | '30' | '90' | 'pregnancy', today: string): string {
  if (range === 'pregnancy') {
    const p = activePregnancy(s);
    if (p) return p.lmpDate;
    return addDays(today, -89);
  }
  return addDays(today, -(Number(range) - 1));
}

export function hasActivePregnancy(s: HealthSnapshot) {
  return activePregnancy(s) != null;
}
