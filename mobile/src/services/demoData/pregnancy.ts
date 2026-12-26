import { addDays } from '@shared/dateUtils';
import { apiRequest } from '../../api/client';
import type { DemoCtx } from './ctx';

/**
 * A delivered pregnancy in her history (the baby's). A running pregnancy must have an LMP within
 * 42 weeks, so it is started and closed in one step, then given its real older dates.
 */
export async function addDeliveredPregnancy(ctx: DemoCtx, babyDob: string, method: 'natural' | null = 'natural'): Promise<void> {
  const past = await apiRequest<{ pregnancy: any }>('/pregnancy', {
    method: 'POST',
    body: { lmpDate: ctx.d(-1), notes: 'Normal delivery at 39 weeks', ...(method ? { conceptionMethod: method } : {}) },
  });
  if (!past.pregnancy?.id) return;
  await apiRequest(`/pregnancy/${past.pregnancy.id}`, {
    method: 'PUT',
    body: {
      lmpDate: addDays(babyDob, -276),
      pregnancyStartDate: addDays(babyDob, -276),
      status: 'delivered',
      isActive: false,
      milestones: [{ date: addDays(babyDob, -150), title: 'First kicks felt', notes: '' }],
      motherHealthRecords: [{ date: addDays(babyDob, -30), weightKg: '68', bloodPressure: '118/76', bloodSugar: '92' }],
      ultrasoundRecords: [{ date: addDays(babyDob, -90), scanType: 'Growth scan', findings: 'Normal growth, cephalic' }],
    },
  });
}

/** Starts a pregnancy with her last period `lmpDaysAgo` days ago (no method: the app works it out). Returns its id. */
export async function startPregnancy(ctx: DemoCtx, lmpDaysAgo: number, method: 'natural' | 'ivf' | 'iui' | null, notes: string): Promise<string | null> {
  const res = await apiRequest<{ pregnancy: any }>('/pregnancy', {
    method: 'POST',
    body: { lmpDate: ctx.d(-lmpDaysAgo), notes, ...(method ? { conceptionMethod: method } : {}) },
  });
  return res.pregnancy?.id ?? null;
}

/** The pregnancy the app started from a positive IVF or IUI result. */
export async function activePregnancyId(): Promise<string | null> {
  const res = await apiRequest<{ activePregnancy: any }>('/pregnancy');
  return res.activePregnancy?.id ?? null;
}

/** First trimester records: positive test, heartbeat, NT scan. */
export async function addEarlyPregnancyRecords(ctx: DemoCtx, id: string, positiveNote: string): Promise<void> {
  const { d } = ctx;
  await apiRequest(`/pregnancy/${id}`, {
    method: 'PUT',
    body: {
      milestones: [
        { date: d(-56), title: 'Positive pregnancy test', notes: positiveNote },
        { date: d(-42), title: 'Heartbeat seen', notes: '' },
        { date: d(-7), title: 'Morning sickness easing', notes: '' },
      ],
      motherHealthRecords: [
        { date: d(-42), weightKg: '58.2', bloodPressure: '110/70', bloodSugar: '88', symptoms: 'Nausea' },
        { date: d(-21), weightKg: '58.9', bloodPressure: '112/72', bloodSugar: '90', symptoms: 'Fatigue' },
        { date: d(-2), weightKg: '59.6', bloodPressure: '114/74', bloodSugar: '91' },
      ],
      ultrasoundRecords: [
        { date: d(-42), scanType: 'Viability scan', findings: 'Single live intrauterine pregnancy, FHR 128 bpm' },
        { date: d(-3), scanType: 'NT scan', findings: 'NT 1.2 mm, low risk' },
      ],
    },
  });
}

/** Records up to week 24: scans, anomaly scan, first kicks, glucose test due. */
export async function addMidPregnancyRecords(ctx: DemoCtx, id: string): Promise<void> {
  const { d } = ctx;
  await apiRequest(`/pregnancy/${id}`, {
    method: 'PUT',
    body: {
      milestones: [
        { date: d(-140), title: 'Positive pregnancy test', notes: 'Home test, confirmed by Dr. Joshi' },
        { date: d(-126), title: 'Heartbeat seen', notes: '' },
        { date: d(-70), title: 'Morning sickness gone', notes: '' },
        { date: d(-35), title: 'First kicks felt', notes: 'Little flutters after dinner' },
      ],
      motherHealthRecords: [
        { date: d(-126), weightKg: '55.0', bloodPressure: '108/68', bloodSugar: '84', symptoms: 'Nausea' },
        { date: d(-84), weightKg: '56.4', bloodPressure: '110/70', bloodSugar: '88' },
        { date: d(-42), weightKg: '58.7', bloodPressure: '112/72', bloodSugar: '90' },
        { date: d(-6), weightKg: '60.9', bloodPressure: '116/74', bloodSugar: '92', symptoms: 'Backache' },
      ],
      ultrasoundRecords: [
        { date: d(-126), scanType: 'Viability scan', findings: 'Single live intrauterine pregnancy, FHR 140 bpm' },
        { date: d(-84), scanType: 'NT scan', findings: 'NT 1.1 mm, low risk' },
        { date: d(-28), scanType: 'Anomaly scan', findings: 'No anomalies seen, placenta posterior' },
      ],
    },
  });
}
