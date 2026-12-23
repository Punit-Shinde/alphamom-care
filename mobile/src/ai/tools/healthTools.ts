/**
 * Deterministic health analytics used by both the Health Insights screen and the
 * on-device assistant. Every number the assistant cites comes from here: the model
 * never does date arithmetic or averaging itself.
 *
 * All functions are pure (snapshot in, compact JSON-safe object out) so they can be
 * unit-tested without React Native, SQLite or the network.
 */
import { addDays, diffDays, getTodayIstDate } from '@shared/dateUtils';
import { cycleGapsFromStarts, roundCycleLength, trimesterForWeek } from '@shared/pregnancyEngine';
import { getDailyLogTrends, getDoseTiming, getNext30Days, getVitalsTrends } from '../insightsTrends';
import { FAMILY_SHARING_ENABLED } from '../../config/features';
import { deriveActiveMode, predictionsPausedFor, type ActiveMode } from '../../state/activeMode';

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isIso = (v: unknown): v is string => typeof v === 'string' && ISO.test(v);
const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const round1 = (n: number) => Math.round(n * 10) / 10;
const clip = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const vaccineLabel = (v: any) => {
  const name = str(v?.vaccineName).trim();
  const dose = str(v?.doseNumber).trim();
  return dose && !name.toLowerCase().includes(dose.toLowerCase()) ? `${name} ${dose}` : name;
};

export interface HealthSnapshot {
  fertilityProfile?: any | null;
  periodCycles: any[];
  pregnancies: any[];
  medicines: any[];
  medicineDoses: any[];
  appointments: any[];
  children: any[];
  vaccineRecords: any[];
  growthRecords: any[];
  ivfCycles: any[];
  iuiCycles: any[];
  /** Health Vitals page and Alphi saves: weight, BP, sugar, notes (not nested in a pregnancy). */
  motherHealthRecords: any[];
  /** Care Notes page and Alphi saves. */
  careNotes: any[];
  /** Sleep, water and baby kicks, one row per day. */
  dailyLogs: any[];
  /** Saved doctors (Doctor page) and family members being cared for. */
  doctorContacts: any[];
  familyCareProfiles: any[];
  /** The journey she picked (stored); the active mode comes from her records first. */
  journey?: string | null;
}

/** The app-wide active mode for a snapshot: the same rule Home, Account and the Pregnancy page use. */
export function snapshotMode(s: HealthSnapshot): ActiveMode {
  return deriveActiveMode(s, s.journey ?? null);
}

const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);

/** Normalises a backup payload (offline or server, camelCase) into a snapshot. */
export function toHealthSnapshot(raw: any): HealthSnapshot {
  return {
    fertilityProfile: raw?.fertilityProfile ?? null,
    periodCycles: arr(raw?.periodCycles),
    pregnancies: arr(raw?.pregnancies),
    medicines: arr(raw?.medicines),
    medicineDoses: arr(raw?.medicineDoses),
    appointments: arr(raw?.appointments),
    children: arr(raw?.children),
    vaccineRecords: arr(raw?.vaccineRecords),
    growthRecords: arr(raw?.growthRecords),
    ivfCycles: arr(raw?.ivfCycles),
    iuiCycles: arr(raw?.iuiCycles),
    // The server backup names the date column recordDate / noteDate; offline uses date
    motherHealthRecords: arr(raw?.motherHealthRecords).map((r) => ({ ...r, date: r?.date ?? r?.recordDate })),
    careNotes: arr(raw?.careNotes).map((n) => ({ ...n, date: n?.date ?? n?.noteDate })),
    dailyLogs: arr(raw?.dailyLogs),
    doctorContacts: arr(raw?.doctorContacts),
    familyCareProfiles: arr(raw?.familyCareProfiles),
    journey: typeof raw?.user?.activeJourney === 'string' ? raw.user.activeJourney : null,
  };
}

/** Vitals for a pregnancy: the ones kept inside it plus Health Vitals entries made during it. */
function pregnancyVitals(s: HealthSnapshot, active: any): any[] {
  const own = arr(active.motherHealthRecords);
  const shared = arr(s.motherHealthRecords).filter(
    (r) => r?.pregnancyId === active.id || (!r?.pregnancyId && isIso(r?.date) && r.date >= active.lmpDate)
  );
  return [...own, ...shared];
}

function stats(values: number[]) {
  if (values.length === 0) return null;
  const avg = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + (b - avg) ** 2, 0) / values.length;
  return {
    avg: round1(avg),
    min: Math.min(...values),
    max: Math.max(...values),
    stdDev: round1(Math.sqrt(variance)),
  };
}

// 1. Cycles ---------------------------------------------------------------------------

export function getCycleSummary(s: HealthSnapshot, args: { months?: number }, today = getTodayIstDate()) {
  const months = clampInt(args?.months, 1, 12, 6);
  const from = addDays(today, -Math.round(months * 30.44));
  const all = s.periodCycles
    .filter((c) => isIso(c?.startDate) && c.startDate <= today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const inWindow = all.filter((c) => c.startDate >= from);

  // Intervals use the cycle just before the window too, so the first logged period counts.
  const firstIdx = all.indexOf(inWindow[0]);
  const chain = firstIdx > 0 ? all.slice(firstIdx - 1) : inWindow;
  // Same gap rule as the Period tab (shared): a gap outside it is a missed or double log
  const intervals = cycleGapsFromStarts(chain.map((c) => c.startDate)).map((g) => g.length);
  const durations = inWindow
    .filter((c) => isIso(c.endDate) && c.endDate >= c.startDate)
    .map((c) => diffDays(c.startDate, c.endDate) + 1)
    .filter((d) => d <= 15);

  const rawCycle = stats(intervals);
  // The average is shown and predicted with as whole days, the same number as the Period tab and Home
  const cycle = rawCycle ? { ...rawCycle, avg: roundCycleLength(rawCycle.avg) } : null;
  // Users who set up Fertility with only a last period date have a profile but no logged cycles;
  // the Fertility page shows estimates from it, so the summary must too.
  const profileLmp = isIso(s.fertilityProfile?.lmpDate) && s.fertilityProfile.lmpDate <= today ? s.fertilityProfile.lmpDate : null;
  const lastLogged = all[all.length - 1];
  const lastStart = lastLogged && (!profileLmp || lastLogged.startDate >= profileLmp) ? lastLogged.startDate : profileLmp;
  const avgForPrediction = cycle?.avg ?? (Number(s.fertilityProfile?.avgCycleLength) || 28);
  // No natural period is predicted during a pregnancy, IVF, Transfer or IUI: Alphi and Insights
  // must not offer a date (same rule as the Period page and the calendar)
  const pausedFor = predictionsPausedFor(snapshotMode(s));
  const predictedNextStart = lastStart && !pausedFor ? addDays(lastStart, Math.round(avgForPrediction || 28)) : null;

  return {
    windowMonths: months,
    periodsLogged: inWindow.length,
    cycleLengthDays: cycle,
    regularity: !cycle ? 'not_enough_data' : cycle.max - cycle.min <= 7 ? 'regular' : 'irregular',
    avgPeriodDurationDays: durations.length ? round1(durations.reduce((a, b) => a + b, 0) / durations.length) : null,
    periodsLoggedInTotal: all.length,
    fertilityProfileSetUp: Boolean(s.fertilityProfile),
    lastPeriodStart: lastStart,
    daysSinceLastPeriod: lastStart ? diffDays(lastStart, today) : null,
    predictedNextStart,
    predictionIsEstimate: true,
    ...(pausedFor ? { predictionsPausedFor: pausedFor } : {}),
    ...(pausedFor === 'pregnancy' ? { predictionsPausedForPregnancy: true } : {}),
    recentNotes: inWindow
      .filter((c) => str(c.notes).trim())
      .slice(-3)
      .map((c) => ({ date: c.startDate, note: clip(str(c.notes)) })),
  };
}

// 2. Pregnancy ------------------------------------------------------------------------

export function getPregnancyProgress(
  s: HealthSnapshot,
  args: { referenceDate?: string },
  today = getTodayIstDate()
) {
  const ref = isIso(args?.referenceDate) ? args.referenceDate : today;
  const active = s.pregnancies.find((p) => p?.isActive === true || p?.isActive === 1);
  if (!active || !isIso(active.lmpDate)) {
    return { hasActivePregnancy: false, pastPregnancies: s.pregnancies.length };
  }
  const days = Math.min(294, Math.max(0, diffDays(active.lmpDate, ref)));
  const week = Math.floor(days / 7) + 1;
  const edd = isIso(active.eddDate) ? active.eddDate : addDays(active.lmpDate, 280);

  const health = pregnancyVitals(s, active)
    .filter((r) => isIso(r?.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  const weights = health
    .map((r) => ({ date: r.date, kg: Number(r.weightKg) }))
    .filter((w) => Number.isFinite(w.kg) && w.kg > 0);
  const latest = health[health.length - 1];
  const scans = arr(active.ultrasoundRecords)
    .filter((r) => isIso(r?.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  const lastScan = scans[scans.length - 1];

  return {
    hasActivePregnancy: true,
    referenceDate: ref,
    gestationalWeek: week,
    gestationalDay: days % 7,
    // What to say to her: completed weeks and days, as her doctor writes it (11w5d)
    completedWeeks: Math.floor(days / 7),
    gestationalAge: `${Math.floor(days / 7)} weeks ${days % 7} days`,
    trimester: trimesterForWeek(week),
    estimatedDueDate: edd,
    daysUntilDueDate: diffDays(ref, edd),
    weight:
      weights.length > 0
        ? {
            firstKg: weights[0].kg,
            latestKg: weights[weights.length - 1].kg,
            changeKg: round1(weights[weights.length - 1].kg - weights[0].kg),
            since: weights[0].date,
            readings: weights.length,
          }
        : null,
    latestVitals: latest
      ? { date: latest.date, bloodPressure: str(latest.bloodPressure) || null, bloodSugar: str(latest.bloodSugar) || null }
      : null,
    scansLogged: scans.length,
    lastScan: lastScan ? { date: lastScan.date, type: str(lastScan.scanType), findings: clip(str(lastScan.findings)) } : null,
    milestonesLogged: arr(active.milestones).length,
    datesAreEstimates: true,
  };
}

// 3. Medication adherence ---------------------------------------------------------------

export function getMedicationAdherence(
  s: HealthSnapshot,
  args: { medicationName?: string; days?: number },
  today = getTodayIstDate()
) {
  const days = clampInt(args?.days, 1, 365, 30);
  const from = addDays(today, -(days - 1));
  const query = str(args?.medicationName).trim().toLowerCase();
  const medById = new Map(s.medicines.map((m) => [m.id, m]));
  const matches = (m: any) =>
    !query ||
    str(m?.medicineName).toLowerCase().includes(query) ||
    str(m?.brandName).toLowerCase().includes(query);

  const doses = s.medicineDoses.filter(
    (d) =>
      isIso(d?.scheduledDate) &&
      d.scheduledDate >= from &&
      d.scheduledDate <= today &&
      medById.has(d.medicineId) &&
      matches(medById.get(d.medicineId))
  );

  type Row = { name: string; taken: number; skipped: number; missed: number; recent: any[] };
  const per = new Map<string, Row>();
  for (const d of doses) {
    const m = medById.get(d.medicineId);
    const row = per.get(d.medicineId) ?? { name: str(m.medicineName), taken: 0, skipped: 0, missed: 0, recent: [] };
    if (d.status === 'taken') row.taken++;
    else if (d.status === 'skipped') row.skipped++;
    else if (d.status === 'missed') row.missed++;
    else continue;
    row.recent.push(d);
    per.set(d.medicineId, row);
  }

  const pct = (r: { taken: number; skipped: number; missed: number }) => {
    const total = r.taken + r.skipped + r.missed;
    return total ? Math.round((r.taken / total) * 100) : null;
  };
  const byTime = (a: any, b: any) =>
    `${a.scheduledDate}${a.scheduledTime}`.localeCompare(`${b.scheduledDate}${b.scheduledTime}`);

  const medications = [...per.values()]
    .map((r) => {
      const ordered = r.recent.sort(byTime);
      let streak = 0;
      for (let i = ordered.length - 1; i >= 0 && ordered[i].status === 'taken'; i--) streak++;
      return {
        name: r.name,
        taken: r.taken,
        skipped: r.skipped,
        missed: r.missed,
        adherencePercent: pct(r),
        currentTakenStreak: streak,
        lastMissedDates: [...new Set(ordered.filter((d) => d.status === 'missed').map((d) => d.scheduledDate))].slice(-3),
      };
    })
    .sort((a, b) => (a.adherencePercent ?? 101) - (b.adherencePercent ?? 101));

  const totals = medications.reduce(
    (acc, m) => ({ taken: acc.taken + m.taken, skipped: acc.skipped + m.skipped, missed: acc.missed + m.missed }),
    { taken: 0, skipped: 0, missed: 0 }
  );

  return {
    windowDays: days,
    from,
    to: today,
    filter: query || null,
    overall: { ...totals, adherencePercent: pct(totals) },
    activeMedicines: s.medicines.filter((m) => m.status === 'active' && matches(m)).length,
    medications: medications.slice(0, 8),
    // New or pending-only medicines have no taken/skipped/missed dose yet but still exist
    medicinesWithNoDoseHistoryInWindow: s.medicines
      .filter((m) => matches(m) && !per.has(m.id))
      .map((m) => str(m.medicineName))
      .slice(0, 8),
  };
}

// 3b. Medicine list --------------------------------------------------------------------

export function getMedicines(
  s: HealthSnapshot,
  args: { status?: 'active' | 'all'; medicationName?: string },
  today = getTodayIstDate()
) {
  const status = args?.status === 'all' ? 'all' : 'active';
  const query = str(args?.medicationName).trim().toLowerCase();
  const list = s.medicines
    .filter((m) => status === 'all' || m.status === 'active' || m.status === 'paused')
    .filter(
      (m) =>
        !query ||
        str(m?.medicineName).toLowerCase().includes(query) ||
        str(m?.brandName).toLowerCase().includes(query)
    );
  const todays = new Map<string, any[]>();
  for (const d of s.medicineDoses) {
    if (d?.scheduledDate !== today) continue;
    const l = todays.get(d.medicineId) ?? [];
    l.push(d);
    todays.set(d.medicineId, l);
  }
  const counts = (st: string) => s.medicines.filter((m) => m.status === st).length;
  return {
    showing: status,
    totals: { active: counts('active'), paused: counts('paused'), completed: counts('completed'), discontinued: counts('discontinued') },
    medicines: list.slice(0, 10).map((m) => ({
      name: str(m.medicineName),
      brand: str(m.brandName) || null,
      strength: str(m.strength) || null,
      form: str(m.displayForm || m.form) || null,
      // Whose medicine it is, so a child's medicine is never read as the mother's
      for: memberLabel(s, m),
      status: str(m.status),
      times: arr(m.reminderTimes),
      frequency: str(m.frequencyType).replace(/_/g, ' '),
      food: str(m.foodInstructionLabel || m.foodInstruction).replace(/_/g, ' ') || null,
      from: isIso(m.startDate) ? m.startDate : null,
      until: isIso(m.endDate) ? m.endDate : null,
      today: (todays.get(m.id) ?? [])
        .sort((a, b) => str(a.scheduledTime).localeCompare(str(b.scheduledTime)))
        .map((d) => `${str(d.scheduledTime)} ${str(d.status)}`),
    })),
  };
}

function childName(s: HealthSnapshot, id: unknown): string {
  return str(s.children.find((c) => c && c.id === id)?.name) || 'unnamed';
}

function memberLabel(s: HealthSnapshot, m: any): string {
  const type = str(m?.forMemberType) || 'self';
  if (type === 'self') return 'mother (the user)';
  if (type === 'child') return `child ${childName(s, m.forMemberId)}`;
  return str(m?.forMemberName) || type;
}

// 4. Appointments -----------------------------------------------------------------------

export function getAppointments(
  s: HealthSnapshot,
  args: { status?: 'upcoming' | 'past' | 'all'; limit?: number },
  today = getTodayIstDate()
) {
  const status = args?.status === 'past' || args?.status === 'all' ? args.status : 'upcoming';
  const limit = clampInt(args?.limit, 1, 10, 5);
  const valid = s.appointments.filter((a) => a && isIso(a.appointmentDate));
  const key = (a: any) => `${a.appointmentDate}${str(a.appointmentTime)}`;
  // Cancelled or already completed visits are not "upcoming"
  const upcoming = valid
    .filter((a) => a.appointmentDate >= today && !['cancelled', 'completed'].includes(str(a.status)))
    .sort((a, b) => key(a).localeCompare(key(b)));
  const past = valid.filter((a) => a.appointmentDate < today).sort((a, b) => key(b).localeCompare(key(a)));
  const list = status === 'upcoming' ? upcoming : status === 'past' ? past : [...upcoming, ...past];

  return {
    status,
    upcomingCount: upcoming.length,
    pastCount: past.length,
    appointments: list.slice(0, limit).map((a) => ({
      date: a.appointmentDate,
      time: str(a.appointmentTime) || null,
      daysFromToday: diffDays(today, a.appointmentDate),
      type: str(a.appointmentType),
      // Whose visit it is, so a child's visit is never read as the mother's
      for: a.childId ? `child ${childName(s, a.childId)}` : 'mother (the user)',
      status: str(a.status) || 'scheduled',
      doctor: str(a.doctorName),
      clinic: str(a.clinicOrHospital) || null,
      purpose: clip(str(a.purpose), 70) || null,
      notes: clip(str(a.notes), 70) || null,
    })),
  };
}

// 5. Notes search -----------------------------------------------------------------------

interface NoteHit {
  date: string;
  source: string;
  text: string;
}

function collectNotes(s: HealthSnapshot): NoteHit[] {
  const out: NoteHit[] = [];
  const add = (date: unknown, source: string, ...parts: unknown[]) => {
    const text = parts.map(str).filter((p) => p.trim()).join(' • ');
    if (isIso(date) && text) out.push({ date, source, text });
  };
  for (const c of s.periodCycles) add(c.startDate, 'period', c.notes);
  for (const m of s.medicines) add(str(m.updatedAt).slice(0, 10) || m.startDate, 'medicine', m.medicineName, m.notes, m.statusReason);
  const medName = new Map(s.medicines.map((m) => [m.id, str(m.medicineName)]));
  for (const d of s.medicineDoses) if (str(d.notes).trim()) add(d.scheduledDate, `dose ${d.status}`, medName.get(d.medicineId), d.notes);
  for (const a of s.appointments) add(a.appointmentDate, 'appointment', a.doctorName, a.purpose, a.notes);
  for (const p of s.pregnancies) {
    add(str(p.createdAt).slice(0, 10) || p.lmpDate, 'pregnancy', p.notes);
    for (const r of arr(p.ultrasoundRecords)) add(r.date, 'scan', r.scanType, r.findings);
    for (const m of arr(p.milestones)) add(m.date, 'pregnancy milestone', m.title ?? m.name, m.notes);
  }
  for (const g of s.growthRecords) add(g.recordedDate, 'child growth', arr(g.milestones).join(', '), g.notes);
  for (const v of s.vaccineRecords) if (v.sourceType !== 'government') add(v.actualDate || v.recommendedDate, 'vaccine', v.vaccineName, v.notes);
  for (const c of [...s.ivfCycles, ...s.iuiCycles]) add(c.startDate ?? c.cycleStartDate ?? str(c.createdAt).slice(0, 10), 'fertility treatment', c.clinicName, c.notes);
  for (const n of arr(s.careNotes)) add(n.date, `${str(n.category).replace(/_/g, ' ') || 'general'} note`, n.title, n.moodTag && `mood ${n.moodTag}`, n.content);
  for (const r of arr(s.motherHealthRecords)) if (str(r.notes).trim()) add(r.date, 'health reading', r.notes);
  return out;
}

export function searchNotes(
  s: HealthSnapshot,
  args: { keyword?: string; startDate?: string; endDate?: string }
) {
  const terms = str(args?.keyword).toLowerCase().split(/\s+/).filter((t) => t.length >= 2);
  // No keyword is allowed only with a start date: "everything I noted since then"
  if (terms.length === 0 && !isIso(args?.startDate)) return { keyword: str(args?.keyword), matches: [], totalMatches: 0, error: 'Keyword or startDate is required' };
  const from = isIso(args?.startDate) ? args.startDate : '0000-00-00';
  const to = isIso(args?.endDate) ? args.endDate : '9999-99-99';

  const hits = collectNotes(s)
    .filter((n) => n.date >= from && n.date <= to)
    .filter((n) => {
      const t = n.text.toLowerCase();
      return terms.every((term) => t.includes(term));
    })
    .sort((a, b) => b.date.localeCompare(a.date));

  return {
    keyword: str(args?.keyword),
    totalMatches: hits.length,
    matches: hits.slice(0, 8).map((h) => {
      const lower = h.text.toLowerCase();
      const at = terms.length ? Math.max(0, lower.indexOf(terms[0]) - 30) : 0;
      return { date: h.date, source: h.source, snippet: clip((at > 0 ? '…' : '') + h.text.slice(at), 100) };
    }),
  };
}

// 5b. IVF and IUI -----------------------------------------------------------------------

export function getTreatmentCycles(s: HealthSnapshot, args: { limit?: number }) {
  const limit = clampInt(args?.limit, 1, 5, 2);
  // A cycle logged without a start date sorts by its first known step, so a new
  // transfer-only cycle is not pushed behind older ones
  const firstDate = (c: any) =>
    [c.startDate, c.stimulationStartDate, c.triggerInjectionDate, c.eggRetrievalDate, c.embryoTransferDate, c.iuiProcedureDate]
      .find(isIso) ?? str(c.createdAt).slice(0, 10);
  const byStart = (a: any, b: any) => firstDate(b).localeCompare(firstDate(a));
  const date = (v: unknown) => (isIso(v) ? v : null);
  return {
    currentMode: snapshotMode(s),
    ivfCycleCount: s.ivfCycles.length,
    iuiCycleCount: s.iuiCycles.length,
    ivf: [...s.ivfCycles].sort(byStart).slice(0, limit).map((c) => ({
      started: date(c.startDate),
      status: str(c.status) || null,
      clinic: str(c.clinicName) || null,
      doctor: str(c.doctorName) || null,
      stimulationStart: date(c.stimulationStartDate),
      eggRetrieval: date(c.eggRetrievalDate),
      eggsRetrieved: c.eggsRetrieved ?? null,
      embryosFrozen: c.embryosFrozen ?? null,
      embryoTransfer: date(c.embryoTransferDate),
      embryoAge: str(c.embryoAge) && c.embryoAge !== 'none' ? c.embryoAge : null,
      transferType: str(c.transferType) || null,
      betaHcgTest: date(c.betaHcgDate),
      betaHcgResult: str(c.betaHcgResult) || null,
      notes: clip(str(c.notes), 70) || null,
    })),
    iui: [...s.iuiCycles].sort(byStart).slice(0, limit).map((c) => ({
      started: date(c.startDate),
      status: str(c.status) || null,
      clinic: str(c.clinicName) || null,
      triggerInjection: date(c.triggerInjectionDate),
      procedure: date(c.iuiProcedureDate),
      pregnancyTest: date(c.pregnancyTestDate),
      pregnancyTestResult: str(c.pregnancyTestResult) || null,
      notes: clip(str(c.notes), 70) || null,
    })),
  };
}

// 5c. Health vitals -------------------------------------------------------------------

export function getHealthRecords(s: HealthSnapshot, args: { limit?: number; days?: number }, today = getTodayIstDate()) {
  const limit = clampInt(args?.limit, 1, 10, 5);
  const days = clampInt(args?.days, 1, 730, 180);
  const from = addDays(today, -(days - 1));
  const active = s.pregnancies.find((p) => p?.isActive === true || p?.isActive === 1);
  const all = [...arr(s.motherHealthRecords), ...(active ? arr(active.motherHealthRecords) : [])]
    .filter((r) => isIso(r?.date) && r.date >= from && r.date <= today)
    .sort((a, b) => `${b.date}${str(b.createdAt)}`.localeCompare(`${a.date}${str(a.createdAt)}`));
  const num = (v: unknown) => {
    const n = parseFloat(str(v));
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const weights = all.map((r) => ({ date: r.date, kg: num(r.weightKg) })).filter((w) => w.kg !== null).reverse();
  return {
    windowDays: days,
    readingsLogged: all.length,
    weight:
      weights.length > 0
        ? {
            firstKg: weights[0].kg,
            latestKg: weights[weights.length - 1].kg,
            changeKg: round1((weights[weights.length - 1].kg as number) - (weights[0].kg as number)),
            since: weights[0].date,
            readings: weights.length,
          }
        : null,
    readings: all.slice(0, limit).map((r) => ({
      date: r.date,
      weightKg: num(r.weightKg),
      bloodPressure: str(r.bloodPressure) || null,
      bloodSugar: str(r.bloodSugar) || null,
      notes: clip(str(r.notes), 70) || null,
    })),
  };
}

// 6. Children ---------------------------------------------------------------------------

export function getChildSummary(s: HealthSnapshot, args: { childName?: string }, today = getTodayIstDate()) {
  const q = str(args?.childName).trim().toLowerCase();
  const kids = s.children.filter((c) => !q || str(c.name).toLowerCase().includes(q));
  return {
    childCount: kids.length,
    children: kids.slice(0, 4).map((c) => {
      const vax = s.vaccineRecords.filter((v) => v.childId === c.id && isIso(v.recommendedDate));
      const given = vax.filter((v) => isIso(v.actualDate));
      const pending = vax.filter((v) => !isIso(v.actualDate)).sort((a, b) => a.recommendedDate.localeCompare(b.recommendedDate));
      const overdue = pending.filter((v) => v.recommendedDate < today);
      const next = pending.find((v) => v.recommendedDate >= today);
      const growth = s.growthRecords
        .filter((g) => g.childId === c.id && isIso(g.recordedDate))
        .sort((a, b) => a.recordedDate.localeCompare(b.recordedDate));
      const latest = growth[growth.length - 1];
      const dueSoFar = vax.filter((v) => v.recommendedDate <= today).length;
      return {
        name: str(c.name),
        ageMonths: isIso(c.dob) ? Math.floor(diffDays(c.dob, today) / 30.44) : null,
        vaccines: {
          given: given.length,
          dueSoFar,
          completionPercent: dueSoFar ? Math.round((given.filter((v) => v.recommendedDate <= today).length / dueSoFar) * 100) : null,
          overdueCount: overdue.length,
          overdue: overdue.slice(0, 4).map((v) => ({ vaccine: vaccineLabel(v), dueDate: v.recommendedDate })),
          next: next ? { vaccine: vaccineLabel(next), dueDate: next.recommendedDate } : null,
        },
        latestGrowth: latest
          ? {
              date: latest.recordedDate,
              weightKg: latest.weightKg ?? null,
              heightCm: latest.heightCm ?? null,
              headCm: latest.headCircumferenceCm ?? null,
            }
          : null,
        growthRecords: growth.length,
      };
    }),
  };
}

// 10. Daily log, trends, next 30 days, doctors --------------------------------------------

const lookback = (days: unknown, today: string, def: number) => addDays(today, -(clampInt(days, 1, 365, def) - 1));

export function getDailyLog(s: HealthSnapshot, args: { days?: number }, today = getTodayIstDate()) {
  const from = lookback(args?.days, today, 7);
  const t = getDailyLogTrends(s, from, today);
  const recent = s.dailyLogs
    .filter((l) => isIso(l?.date) && l.date >= from && l.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 7)
    .map((l) => ({ date: l.date, sleepHours: l.sleepHours ?? null, waterGlasses: l.waterGlasses ?? null, kickCount: l.kickCount ?? null }));
  return {
    from,
    daysLogged: new Set([...t.sleep, ...t.water, ...t.kicks].map((p) => p.date)).size,
    avgSleepHours: t.avgSleep,
    avgWaterGlasses: t.avgWater,
    avgKicks: t.avgKicks,
    today: t.today ? { sleepHours: t.today.sleepHours ?? null, waterGlasses: t.today.waterGlasses ?? null, kickCount: t.today.kickCount ?? null } : null,
    recent,
  };
}

export function getHealthTrends(s: HealthSnapshot, args: { days?: number }, today = getTodayIstDate()) {
  const from = lookback(args?.days, today, 30);
  const v = getVitalsTrends(s, from, today);
  const timing = getDoseTiming(s, from, today);
  const last = <T,>(a: T[]) => (a.length ? a[a.length - 1] : null);
  return {
    from,
    weight: v.weight.length ? { first: v.weight[0], latest: last(v.weight), readings: v.weight.length } : null,
    latestBp: v.latestBp,
    highBpReadings: v.highBpReadings,
    latestSugar: last(v.sugar),
    pregnancyWeightGain: v.pregnancyGain,
    doseTimingBySlot: timing.rows.filter((r) => r.total > 0).map((r) => ({ slot: r.slot, takenPercent: r.takenPercent, missed: r.missed, skipped: r.skipped })),
    mostMissedTimeOfDay: timing.worstSlot,
    typicalDelayMinutes: timing.medianDelayMin,
  };
}

export function getUpcoming(s: HealthSnapshot, _args: unknown, today = getTodayIstDate()) {
  return { from: today, until: addDays(today, 30), items: getNext30Days(s, today).slice(0, 12) };
}

export function getDoctors(s: HealthSnapshot, args: { name?: string }) {
  const want = str(args?.name).toLowerCase().replace(/^dr\.?\s+/, '').trim();
  const doctors = s.doctorContacts
    .filter((d) => !want || str(d.doctorName).toLowerCase().includes(want) || str(d.specialty).toLowerCase().includes(want))
    .slice(0, 8)
    .map((d) => ({
      name: str(d.doctorName),
      specialty: str(d.specialty) || null,
      clinic: str(d.clinicOrHospital) || null,
      phone: str(d.phone) || null,
      whatsapp: str(d.whatsapp) || null,
      address: clip(str(d.address)) || null,
    }));
  const family = (FAMILY_SHARING_ENABLED ? s.familyCareProfiles : []).slice(0, 6).map((f) => ({
    name: str(f.name ?? f.fullName),
    relation: str(f.relation ?? f.relationship) || null,
  }));
  return { doctors, savedDoctors: s.doctorContacts.length, family };
}

// Tool registry -------------------------------------------------------------------------

export interface ToolSchema {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export const HEALTH_TOOL_SCHEMAS: ToolSchema[] = [
  {
    name: 'getCycleSummary',
    description: 'Period history: cycle length average, shortest, longest and variation, period duration, last period and estimated next period.',
    parameters: {
      type: 'object',
      properties: { months: { type: 'number', description: 'Past months to analyse, 1 to 12' } },
      required: ['months'],
    },
  },
  {
    name: 'getPregnancyProgress',
    description: 'Active pregnancy: gestational week and day, trimester, due date countdown, weight change, latest vitals and scans.',
    parameters: {
      type: 'object',
      properties: { referenceDate: { type: 'string', description: 'YYYY-MM-DD, defaults to today' } },
    },
  },
  {
    name: 'getMedicationAdherence',
    description: 'Taken, skipped and missed dose counts, adherence percent and current streak per medicine.',
    parameters: {
      type: 'object',
      properties: {
        medicationName: { type: 'string', description: 'Optional medicine or brand name filter, e.g. Progesterone' },
        days: { type: 'number', description: 'Lookback window in days, e.g. 7, 30, 90' },
      },
      required: ['days'],
    },
  },
  {
    name: 'getMedicines',
    description: 'The medicines the user has added: name, strength, times, how often, dates, status, and today\'s doses.',
    parameters: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['active', 'all'], description: 'active (default) or all including finished' },
        medicationName: { type: 'string', description: 'Optional medicine or brand name filter' },
      },
    },
  },
  {
    name: 'getTreatmentCycles',
    description: 'IVF and IUI cycles: start, stimulation, egg retrieval, embryo transfer, trigger, procedure and test dates.',
    parameters: {
      type: 'object',
      properties: { limit: { type: 'number', description: 'Latest cycles of each kind, default 2' } },
    },
  },
  {
    name: 'getAppointments',
    description: 'Upcoming or past doctor appointments with date, type, doctor, clinic and purpose.',
    parameters: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['upcoming', 'past', 'all'] },
        limit: { type: 'number', description: 'Max records, default 5' },
      },
      required: ['status'],
    },
  },
  {
    name: 'searchNotes',
    description: 'Search the notes the user wrote: care notes, mood, questions for the doctor, periods, medicines, skipped doses, appointments, health readings, scans, milestones and child records.',
    parameters: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: 'Word or phrase to search for. Leave empty with a startDate to list all recent notes.' },
        startDate: { type: 'string', description: 'Optional YYYY-MM-DD' },
        endDate: { type: 'string', description: 'Optional YYYY-MM-DD' },
      },
      required: [],
    },
  },
  {
    name: 'getHealthRecords',
    description: 'The mother\'s own weight, blood pressure and blood sugar readings, newest first, with weight change.',
    parameters: {
      type: 'object',
      properties: {
        days: { type: 'number', description: 'Lookback window in days, default 180' },
        limit: { type: 'number', description: 'Max readings, default 5' },
      },
    },
  },
  {
    name: 'getDailyLog',
    description: 'Daily log: sleep hours, glasses of water and baby kicks per day, with averages and today\'s values.',
    parameters: {
      type: 'object',
      properties: { days: { type: 'number', description: 'Lookback window in days, default 7' } },
    },
  },
  {
    name: 'getHealthTrends',
    description: 'Trends over a period: weight change, latest BP and sugar, high BP count, pregnancy weight gain against the expected range, and which time of day doses are missed most.',
    parameters: {
      type: 'object',
      properties: { days: { type: 'number', description: 'Lookback window in days, default 30' } },
    },
  },
  {
    name: 'getUpcoming',
    description: 'Everything in the next 30 days: appointments, vaccines due and medicine courses ending.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'getDoctors',
    description: 'Saved doctors with specialty, clinic, phone and WhatsApp, and family members being cared for.',
    parameters: {
      type: 'object',
      properties: { name: { type: 'string', description: 'Optional doctor name or specialty filter' } },
    },
  },
  {
    name: 'getChildSummary',
    description: 'Per child: age, vaccines given, overdue and next due, and latest growth measurement.',
    parameters: {
      type: 'object',
      properties: { childName: { type: 'string', description: 'Optional child name filter' } },
    },
  },
];

export type ToolName =
  | 'getCycleSummary'
  | 'getPregnancyProgress'
  | 'getMedicationAdherence'
  | 'getMedicines'
  | 'getTreatmentCycles'
  | 'getAppointments'
  | 'searchNotes'
  | 'getHealthRecords'
  | 'getChildSummary'
  | 'getDailyLog'
  | 'getHealthTrends'
  | 'getUpcoming'
  | 'getDoctors';

export const HEALTH_TOOLS: Record<ToolName, (s: HealthSnapshot, args: any, today?: string) => unknown> = {
  getCycleSummary,
  getPregnancyProgress,
  getMedicationAdherence,
  getMedicines,
  getTreatmentCycles,
  getAppointments,
  searchNotes,
  getHealthRecords,
  getChildSummary,
  getDailyLog,
  getHealthTrends,
  getUpcoming,
  getDoctors,
};

export const MAX_TOOL_JSON_CHARS = 1500;

/**
 * Serialises a tool result under the size cap while keeping it valid JSON: the longest
 * array is halved until it fits, so the model never sees a cut-off object.
 */
export function compactJson(value: unknown, maxChars = MAX_TOOL_JSON_CHARS): string {
  let json = JSON.stringify(value);
  if (json.length <= maxChars) return json;
  const copy = JSON.parse(json);
  for (let guard = 0; guard < 40 && json.length > maxChars; guard++) {
    let longest: { parent: any; key: string | number; len: number } | null = null;
    const walk = (node: any) => {
      if (!node || typeof node !== 'object') return;
      for (const [k, v] of Object.entries(node)) {
        if (Array.isArray(v) && v.length > 1 && (!longest || v.length > longest.len)) {
          longest = { parent: node, key: k, len: v.length };
        }
        walk(v);
      }
    };
    walk(copy);
    if (!longest) break;
    const { parent, key, len } = longest as { parent: any; key: string | number; len: number };
    parent[key] = parent[key].slice(0, Math.max(1, Math.floor(len / 2)));
    copy.truncated = true;
    json = JSON.stringify(copy);
  }
  return json.length <= maxChars ? json : JSON.stringify({ error: 'Result too large', truncated: true });
}

/** Runs a tool by name for the model. Never throws: errors come back as JSON. */
export function executeToolSafely(
  snapshot: HealthSnapshot,
  name: string,
  argsJson: string,
  today = getTodayIstDate()
): string {
  const fn = (HEALTH_TOOLS as Record<string, (s: HealthSnapshot, a: any, t?: string) => unknown>)[name];
  if (!fn) return JSON.stringify({ error: `Unknown tool: ${name}` });
  try {
    const args = argsJson && argsJson.trim() ? JSON.parse(argsJson) : {};
    return compactJson(fn(snapshot, args && typeof args === 'object' ? args : {}, today));
  } catch (err: any) {
    return JSON.stringify({ error: err?.message ?? 'Tool failed' });
  }
}

// Chart helpers (used by the Insights screen, not exposed to the model) -----------------

export interface DayDoseCell {
  date: string;
  taken: number;
  skipped: number;
  missed: number;
}

/** Per-day dose outcomes for the last `days` days, oldest first. */
export function getDailyDoseGrid(s: HealthSnapshot, days = 28, today = getTodayIstDate()): DayDoseCell[] {
  const from = addDays(today, -(days - 1));
  const live = new Set(s.medicines.map((m) => m.id));
  const cells = new Map<string, DayDoseCell>();
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    cells.set(date, { date, taken: 0, skipped: 0, missed: 0 });
  }
  for (const d of s.medicineDoses) {
    const cell = cells.get(d?.scheduledDate);
    if (!cell || !live.has(d.medicineId)) continue;
    if (d.status === 'taken') cell.taken++;
    else if (d.status === 'skipped') cell.skipped++;
    else if (d.status === 'missed') cell.missed++;
  }
  return [...cells.values()];
}

/** Cycle lengths (days between consecutive period starts), oldest first, for a sparkline. */
export function getCycleLengthSeries(s: HealthSnapshot, max = 8, today = getTodayIstDate()) {
  const starts = s.periodCycles
    .map((c) => c?.startDate)
    .filter((d): d is string => isIso(d) && d <= today)
    .sort();
  return cycleGapsFromStarts(starts)
    .map((g) => ({ start: g.to, length: g.length }))
    .slice(-max);
}
