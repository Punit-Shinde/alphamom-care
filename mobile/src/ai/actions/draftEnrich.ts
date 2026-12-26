import { getTodayIstDate } from '@shared/dateUtils';
import { apiRequest } from '../../api/client';
import { formatDateByPref, formatTimeByPref } from '../../preferences/dateTimePrefs';
import type { PendingDraft } from './draftTypes';
import type { AlphiPage } from '../store';

/** How dates and times are written in choice labels: the user's chosen formats. */
export interface DraftFormats {
  formatDate: (iso: string) => string;
  formatTime: (hhmm: string) => string;
}
const DEFAULT_FORMATS: DraftFormats = { formatDate: (v) => formatDateByPref(v), formatTime: (v) => formatTimeByPref(v) };

/**
 * Fills the choices that come from the user's own records: saved doctors for an appointment,
 * and today's open doses for "I took my iron". Nothing is picked for the user here.
 */
export async function enrichDrafts(
  drafts: PendingDraft[],
  message = '',
  fmt: DraftFormats = DEFAULT_FORMATS
): Promise<PendingDraft[]> {
  const needsDoctors = drafts.some((d) => d.asks?.some((a) => a.key === 'apptDoctor'));
  // Doses of each day named ("I forgot iron yesterday"); today when none is
  const doseDays = [...new Set(drafts.filter((d) => d.kind === 'dose').map((d) => d.dose?.date ?? ''))];

  const [doctors, ...dayDoses] = await Promise.all([
    needsDoctors
      ? apiRequest<{ doctors: any[] }>('/doctors').then((r) => r.doctors ?? []).catch(() => [])
      : Promise.resolve([] as any[]),
    ...doseDays.map((day) =>
      apiRequest<{ doses: any[] }>(day ? `/medicines/doses/today?date=${day}` : '/medicines/doses/today')
        .then((r) => r.doses ?? [])
        .catch(() => [] as any[])
    ),
  ]);
  const dosesOn = (day = '') => dayDoses[doseDays.indexOf(day)] ?? [];

  const out: PendingDraft[] = [];
  for (const d of drafts) {
    if (d.kind === 'edit' && d.edit) out.push(await enrichEdit(d, fmt));
    else if (d.kind === 'vaccine' && d.vaccine) out.push(await enrichVaccine(d, fmt));
    else if (d.kind === 'manage' && d.manage) out.push(await enrichManage(d, fmt));
    else out.push(d);
  }
  drafts = out;

  return drafts.map((d) => {
    let next = d;
    if (needsDoctors && next.asks?.some((a) => a.key === 'apptDoctor')) {
      const options = doctors
        .filter((doc) => String(doc.doctorName || '').trim())
        .slice(0, 6)
        .map((doc) => ({
          label: `Dr. ${String(doc.doctorName).replace(/^dr\.?\s+/i, '')}${doc.specialty ? ` • ${doc.specialty}` : ''}`,
          value: `${doc.doctorName}|${doc.clinicOrHospital || ''}`,
        }));
      next = { ...next, asks: next.asks!.map((a) => (a.key === 'apptDoctor' ? { ...a, options } : a)) };
    }
    if (next.kind === 'dose' && next.dose) {
      const open = dosesOn(next.dose.date).filter((x) => ['pending', 'snoozed', 'missed'].includes(String(x.status)));
      const want = next.dose.medicineName.toLowerCase().trim();
      const words = want.split(/\s+/).filter((w) => w.length >= 3);
      const matching = want
        ? open.filter((x) => {
            const n = String(x.medicineName || '').toLowerCase();
            return n.includes(want) || want.includes(n) || words.some((w) => n.includes(w));
          })
        : [];
      const list = matching.length ? matching : open;
      if (!list.length) {
        // Nothing to mark today: keep what was said as a note instead, after the user confirms
        return {
          ...next,
          kind: 'note',
          asks: [],
          warnings: ['dose_none'],
          dose: undefined,
          note: { category: 'general', date: next.dose.date ?? getTodayIstDate(), moodTag: '', title: '', content: (message.trim() || originalText(next)).slice(0, 2000) },
        };
      }
      const options = list.slice(0, 6).map((x) => ({
        label: `${x.medicineName}${x.strength && x.strength !== "Don't know" ? ` ${x.strength}` : ''} • ${fmt.formatTime(x.scheduledTime)}`,
        value: `${x.id}|${x.scheduledTime}|${x.medicineName}`,
      }));
      if (matching.length === 1) {
        // The name and today's schedule point at one dose: show it on the card to confirm
        const [doseId, scheduledTime, medicineName] = options[0].value.split('|');
        next = { ...next, asks: [], dose: { ...next.dose, doseId, scheduledTime, medicineName } };
      } else {
        next = { ...next, asks: [{ key: 'doseWhich', options }] };
      }
    }
    return next;
  });
}

function originalText(d: PendingDraft): string {
  const verb = d.dose?.action === 'skip' ? 'Skipped' : 'Took';
  return `${verb} ${d.dose?.medicineName || ''}`.trim();
}

const words = (s: string) =>
  s
    .toLowerCase()
    .replace(/^dr\.?\s+/, '')
    .split(/[^a-z0-9\u0900-\u097f]+/)
    .filter((w) => w.length >= 2 && !STOP.has(w));
const STOP = new Set(['the', 'my', 'of', 'to', 'and', 'for', 'as', 'on', 'at', 'in', 'is', 'was', 'got', 'given', 'gave', 'took', 'taken', 'done', 'today', 'yesterday', 'mark', 'vaccine', 'vaccination', 'shot', 'jab', 'dose', 'his', 'her', 'baby', 'dr']);

/** The query names something (not only filler words). */
const hasWords = (query: string) => words(query).length > 0;

/** How many words of the query appear in the text. */
const score = (query: string, text: string) => {
  const hay = ` ${text.toLowerCase()} `;
  return words(query).filter((w) => hay.includes(w)).length;
};

/** Picks the record to change: one clear match is shown to confirm, otherwise a short list to choose from. */
async function enrichEdit(d: PendingDraft, fmt: DraftFormats): Promise<PendingDraft> {
  const e = d.edit!;
  const today = getTodayIstDate();
  let rows: { id: string; label: string; start: string; text: string }[] = [];
  try {
    if (e.target === 'medicine') {
      const r = await apiRequest<{ active?: any[]; paused?: any[] }>('/medicines');
      rows = [...(r.active ?? []), ...(r.paused ?? [])].map((m) => ({
        id: m.id,
        label: `${m.medicineName}${m.strength && m.strength !== "Don't know" ? ` ${m.strength}` : ''}${Array.isArray(m.reminderTimes) && m.reminderTimes.length ? ` • ${m.reminderTimes.map(fmt.formatTime).join(', ')}` : ''}`,
        start: m.startDate || today,
        text: `${m.medicineName} ${m.brandName || ''}`,
      }));
    } else if (e.target === 'appointment') {
      const r = await apiRequest<{ appointments?: any[] }>('/appointments');
      rows = (r.appointments ?? [])
        .filter((a) => String(a.appointmentDate) >= today && (!a.status || a.status === 'scheduled'))
        .map((a) => ({
          id: a.id,
          label: `Dr. ${String(a.doctorName || '').replace(/^dr\.?\s+/i, '')} • ${fmt.formatDate(a.appointmentDate)} ${a.appointmentTime ? fmt.formatTime(a.appointmentTime) : ''}`.trim(),
          start: a.appointmentDate,
          text: `${a.doctorName} ${a.appointmentType || ''} ${a.purpose || ''}`,
        }));
    } else {
      const r = await apiRequest<{ doctors?: any[] }>('/doctors');
      rows = (r.doctors ?? []).map((x) => ({
        id: x.id,
        label: `Dr. ${String(x.doctorName || '').replace(/^dr\.?\s+/i, '')}${x.specialty ? ` • ${x.specialty}` : ''}`,
        start: '',
        text: `${x.doctorName} ${x.specialty || ''}`,
      }));
    }
  } catch {
    rows = [];
  }
  if (!rows.length) {
    const page = e.target === 'medicine' ? 'medList' : e.target === 'appointment' ? 'appointments' : 'doctors';
    return { ...d, kind: 'redirect', asks: [], edit: undefined, redirect: { page } };
  }
  const scored = rows.map((r) => ({ r, n: e.query ? score(e.query, r.text) : 0 }));
  const best = Math.max(...scored.map((x) => x.n));
  const matches = best > 0 ? scored.filter((x) => x.n === best).map((x) => x.r) : [];
  const asks = d.asks ?? [];
  // Only a real match is shown to confirm. A name that matches nothing never picks the only record.
  if (matches.length === 1) {
    const r = matches[0];
    return { ...d, asks: asks.filter((a) => a.key !== 'editWhich'), edit: { ...e, recordId: r.id, recordLabel: r.label, recordStart: r.start } };
  }
  const list = (matches.length ? matches : rows).slice(0, 6);
  const options = list.map((r) => ({ label: r.label, value: `${r.id}|${r.label.replace(/\|/g, ' ')}|${r.start}` }));
  const noMatch = !matches.length && hasWords(e.query) ? e.query : undefined;
  return { ...d, asks: asks.map((a) => (a.key === 'editWhich' ? { ...a, options, ...(noMatch ? { noMatch } : {}) } : a)) };
}

/** The page where a manage command is done by hand, when Alphi finds nothing to act on. */
const MANAGE_PAGE: Record<string, AlphiPage> = { medicine: 'medList', appointment: 'appointments', note: 'careNotes', dose: 'medicines', period: 'fertility' };

/** Finds the record a delete / pause / resume / cancel / snooze / period-ended command is about. */
async function enrichManage(d: PendingDraft, fmt: DraftFormats): Promise<PendingDraft> {
  const m = d.manage!;
  if (m.target === 'app') return { ...d, asks: [] };
  const today = getTodayIstDate();
  const toPage = (): PendingDraft => ({ ...d, kind: 'redirect', asks: [], manage: undefined, redirect: { page: MANAGE_PAGE[m.target] ?? 'home' } });
  const strengthOf = (x: any) => (x.strength && x.strength !== "Don't know" ? ` ${x.strength}` : '');
  const whose = (x: any) => (x.forMemberType === 'child' && x.forMemberName ? ` • ${x.forMemberName}` : '');
  let rows: { id: string; label: string; text: string }[] = [];
  try {
    if (m.target === 'medicine') {
      const r = await apiRequest<{ active?: any[]; paused?: any[] }>('/medicines');
      const list = m.action === 'pause' ? r.active ?? [] : m.action === 'resume' ? r.paused ?? [] : [...(r.active ?? []), ...(r.paused ?? [])];
      rows = list.map((x) => ({ id: x.id, label: `${x.medicineName}${strengthOf(x)}${whose(x)}`, text: `${x.medicineName} ${x.brandName || ''} ${x.forMemberName || ''}` }));
    } else if (m.target === 'appointment') {
      const r = await apiRequest<{ appointments?: any[] }>('/appointments');
      rows = (r.appointments ?? [])
        .filter((a) => String(a.appointmentDate) >= today && (!a.status || a.status === 'scheduled'))
        .sort((a, b) => `${a.appointmentDate}${a.appointmentTime || ''}`.localeCompare(`${b.appointmentDate}${b.appointmentTime || ''}`))
        .map((a) => ({
          id: a.id,
          label: `Dr. ${String(a.doctorName || '').replace(/^dr\.?\s+/i, '')} • ${fmt.formatDate(a.appointmentDate)} ${a.appointmentTime ? fmt.formatTime(a.appointmentTime) : ''}`.trim(),
          text: `${a.doctorName} ${a.appointmentType || ''} ${a.purpose || ''} ${a.clinicOrHospital || ''}`,
        }));
    } else if (m.target === 'note') {
      const r = await apiRequest<{ notes?: any[] }>('/notes');
      rows = (r.notes ?? []).slice(0, 30).map((n) => {
        const body = String(n.title || n.content || '').replace(/\s+/g, ' ').trim();
        return { id: n.id, label: `${body.length > 40 ? `${body.slice(0, 40)}…` : body}${n.date ? ` • ${fmt.formatDate(n.date)}` : ''}`, text: `${n.title || ''} ${n.content || ''}` };
      });
    } else if (m.target === 'dose') {
      const r = await apiRequest<{ doses?: any[] }>('/medicines/doses/today');
      rows = (r.doses ?? [])
        .filter((x) => x.status === 'pending' || x.status === 'snoozed')
        .map((x) => ({ id: x.id, label: `${x.medicineName || x.medicine?.medicineName || ''} • ${fmt.formatTime(x.scheduledTime)}`, text: `${x.medicineName || x.medicine?.medicineName || ''}` }));
    } else if (m.target === 'period') {
      const r = await apiRequest<{ periodHistory?: any[] }>('/fertility');
      const last = (r.periodHistory ?? [])[0];
      // The latest period only, and only when the end date is not before it started
      if (last && String(last.startDate) <= m.value) rows = [{ id: last.id, label: fmt.formatDate(last.startDate), text: '' }];
    }
  } catch {
    rows = [];
  }
  if (!rows.length) return toPage();
  const scored = rows.map((r) => ({ r, n: m.query ? score(m.query, r.text) : 0 }));
  const best = Math.max(...scored.map((x) => x.n));
  const matches = best > 0 ? scored.filter((x) => x.n === best).map((x) => x.r) : [];
  const asks = (d.asks ?? []).filter((a) => a.key !== 'manageWhich');
  // Only a real match is shown to confirm: "delete paracetamol" never offers to delete Iron.
  // The latest period, and the one open dose when none is named, are the only ones it can be.
  const onlyOne = rows.length === 1 && (m.target === 'period' || (m.target === 'dose' && !hasWords(m.query)));
  if (matches.length === 1 || onlyOne) {
    const r = matches[0] ?? rows[0];
    return { ...d, asks, manage: { ...m, recordId: r.id, recordLabel: r.label } };
  }
  const options = (matches.length ? matches : rows).slice(0, 6).map((r) => ({ label: r.label, value: `${r.id}|${r.label.replace(/\|/g, ' ')}` }));
  const noMatch = !matches.length && hasWords(m.query) ? m.query : undefined;
  return { ...d, asks: [{ key: 'manageWhich', options, ...(noMatch ? { noMatch } : {}) }, ...asks] };
}

/** Finds the vaccine that was given among the children's due vaccines. */
async function enrichVaccine(d: PendingDraft, fmt: DraftFormats): Promise<PendingDraft> {
  const v = d.vaccine!;
  const toChildren = (): PendingDraft => ({ ...d, kind: 'redirect', asks: [], vaccine: undefined, redirect: { page: 'children' } });
  let children: any[] = [];
  try {
    children = (await apiRequest<{ children?: any[] }>('/children')).children ?? [];
  } catch {
    return toChildren();
  }
  if (!children.length) return toChildren();
  const named = children.filter((c) => c.name && score(String(c.name), v.query) > 0);
  const pool = named.length ? named : children;
  type Vax = { childId: string; childName: string; id: string; name: string; date: string };
  const due: Vax[] = [];
  /** Already given: kept to say so when the named vaccine is one of these. */
  const given: Vax[] = [];
  for (const c of pool) {
    try {
      const r = await apiRequest<{ governmentSchedule?: any[]; customVaccines?: any[] }>(`/children/${c.id}/vaccines`);
      for (const x of [...(r.governmentSchedule ?? []), ...(r.customVaccines ?? [])]) {
        (x.actualDate ? given : due).push({
          childId: c.id,
          childName: String(c.name || ''),
          id: x.id,
          name: `${x.vaccineName}${x.doseNumber && !String(x.vaccineName).includes(String(x.doseNumber)) ? ` (${x.doseNumber})` : ''}`,
          date: String(x.actualDate || x.recommendedDate || ''),
        });
      }
    } catch {
      // skip this child
    }
  }
  if (!due.length) return toChildren();
  due.sort((a, b) => a.date.localeCompare(b.date));
  const scored = due.map((x) => ({ x, n: score(v.query, x.name) }));
  const best = Math.max(...scored.map((s2) => s2.n));
  const matches = best > 0 ? scored.filter((s2) => s2.n === best).map((s2) => s2.x) : [];
  // The named vaccine matches one already given better than any still due: say so above the choices,
  // so a different vaccine is not marked by mistake
  const givenScored = given.map((x) => ({ x, n: score(v.query, x.name) }));
  const givenBest = givenScored.length ? Math.max(...givenScored.map((s2) => s2.n)) : 0;
  const givenHit = givenBest > Math.max(0, best) ? givenScored.find((s2) => s2.n === givenBest)!.x : null;
  const alreadyGiven = givenHit
    ? { vaccine: givenHit.name, child: givenHit.childName, date: fmt.formatDate(givenHit.date) }
    : undefined;
  const asks = d.asks ?? [];
  if (matches.length === 1 && !givenHit) {
    const m = matches[0];
    return {
      ...d,
      asks: asks.filter((a) => a.key !== 'vaxWhich'),
      vaccine: { ...v, childId: m.childId, childName: m.childName, vaccineId: m.id, vaccineName: m.name },
    };
  }
  // Oldest due first: the one just given is usually the earliest still open
  const list = (matches.length ? matches : due).slice(0, 6);
  const many = pool.length > 1;
  const options = list.map((x) => ({
    label: `${many ? `${x.childName} • ` : ''}${x.name}${x.date ? ` • ${fmt.formatDate(x.date)}` : ''}`,
    value: `${x.childId}|${x.id}|${x.name.replace(/\|/g, ' ')}|${x.childName.replace(/\|/g, ' ')}`,
  }));
  return { ...d, asks: asks.map((a) => (a.key === 'vaxWhich' ? { ...a, options, alreadyGiven } : a)) };
}
