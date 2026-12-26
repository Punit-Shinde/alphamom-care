// Runs the Alphi phrase test set (fixtures/alphiPhrases.mjs) through the same decision the chat
// makes (decide.ts), against a sample of her records, and prints how many came out right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideMessage } from '../src/ai/chat/decide.ts';
import { instantAnswer, instantIntent } from '../src/ai/chat/instantAnswers.ts';
import { ai } from '../src/ai/i18n.ts';
import { CareChatSession, estimateTokens } from '../src/ai/chat/orchestrator.ts';
import { toHealthSnapshot } from '../src/ai/tools/healthTools.ts';
import { getPhaseProfile } from '../../shared/src/phaseProfile.ts';
import { diffDays } from '../../shared/src/dateUtils.ts';
import { PHRASES } from './fixtures/alphiPhrases.mjs';

const TODAY = '2026-12-17';
const NOW = '13:00';

const dose = (id, medicineId, date, time, status, quantity = '1 Tablet') => ({ id, medicineId, scheduledDate: date, scheduledTime: time, status, quantity });
const RECORDS = {
  user: { activeJourney: 'pregnancy' },
  pregnancies: [{ id: 'p1', isActive: true, lmpDate: '2026-09-29', conceptionMethod: 'natural' }],
  medicines: [
    { id: 'm1', medicineName: 'Iron', strength: '100 mg', displayForm: 'Tablet', status: 'active', forMemberType: 'self', foodInstruction: 'after_food' },
    { id: 'm2', medicineName: 'Folic Acid', strength: '5 mg', displayForm: 'Tablet', status: 'active', forMemberType: 'self' },
    { id: 'm3', medicineName: 'Calpol', strength: '', displayForm: 'Syrup', status: 'active', forMemberType: 'child', forMemberId: 'c1', forMemberName: 'Old name' },
  ],
  medicineDoses: [
    dose('d1', 'm2', TODAY, '09:00', 'taken'),
    dose('d2', 'm1', TODAY, '11:00', 'pending'),
    dose('d3', 'm1', TODAY, '21:00', 'pending'),
    dose('d4', 'm3', TODAY, '20:00', 'pending', '5 ml'),
    dose('d5', 'm2', '2026-12-18', '09:00', 'pending'),
  ],
  appointments: [
    { id: 'a1', appointmentDate: '2026-12-26', appointmentTime: '10:30', doctorName: 'Shah', clinicOrHospital: 'City Clinic', appointmentType: 'Checkup', status: 'scheduled' },
    { id: 'a0', appointmentDate: '2026-12-01', appointmentTime: '10:00', doctorName: 'Shah', status: 'completed' },
  ],
  children: [{ id: 'c1', name: 'Aarav', dob: '2026-08-01' }],
  vaccineRecords: [
    { id: 'v1', childId: 'c1', vaccineName: 'BCG', recommendedDate: '2026-08-01', actualDate: '2026-08-01' },
    { id: 'v2', childId: 'c1', vaccineName: 'OPV', doseNumber: '1', recommendedDate: '2026-12-10' },
    { id: 'v3', childId: 'c1', vaccineName: 'Penta', doseNumber: '2', recommendedDate: '2026-12-29' },
  ],
  periodCycles: [
    { id: 'pc1', startDate: '2026-10-20', endDate: '2026-10-24' },
    { id: 'pc2', startDate: '2026-11-17', endDate: '2026-11-21' },
    { id: 'pc3', startDate: '2026-12-15', endDate: '2026-12-19' },
  ],
  doctorContacts: [{ doctorName: 'Mehta', specialty: 'Gynecologist', phone: '9876543210' }],
};

const pregnantSnap = toHealthSnapshot(RECORDS);
const periodSnap = toHealthSnapshot({ ...RECORDS, user: { activeJourney: 'planning' }, pregnancies: [], children: [], vaccineRecords: [] });
const PROFILES = {
  pregnant: getPhaseProfile({ activeJourney: 'pregnancy', conceptionMethod: 'natural', hasChildren: true }, { pregnancies: RECORDS.pregnancies, children: RECORDS.children }),
  period: getPhaseProfile({ activeJourney: 'planning', hasChildren: false }),
};
const SNAPS = { pregnant: pregnantSnap, period: periodSnap };

const ctx = (lang = 'en') => ({
  lang,
  today: TODAY,
  now: NOW,
  formatDate: (iso) => iso.split('-').reverse().join('-'),
  formatTime: (t) => t,
});

/** Why a phrase came out wrong, or '' when right. */
function check(p) {
  const profile = p.profile ?? 'pregnant';
  const d = decideMessage(p.text, { source: 'chat', snapshot: SNAPS[profile], profile: PROFILES[profile], ctx: ctx() });
  const e = p.expect;
  const got = d.type === 'drafts' ? `drafts:${d.drafts.map((x) => x.kind).join(',')}` : d.type === 'instant' ? `instant:${d.answer.intent}` : d.type === 'off' ? `off:${d.module}` : d.type === 'model' ? `model:${d.tools.join(',')}` : d.type;
  if (e.draft) {
    if (d.type !== 'drafts' || d.drafts[0].kind !== e.draft) return got;
    const data = d.drafts[0][e.draft];
    for (const [k, v] of Object.entries(e.fields ?? {})) {
      if (JSON.stringify(data?.[k]) !== JSON.stringify(v)) return `${got} ${k}=${JSON.stringify(data?.[k])}`;
    }
    if (e.days && (!data?.endDate || diffDays(data.startDate, data.endDate) + 1 !== e.days)) return `${got} days=${data?.endDate ? diffDays(data.startDate, data.endDate) + 1 : 'none'}`;
    return '';
  }
  if (e.manage) {
    const m = d.type === 'drafts' && d.drafts[0].kind === 'manage' ? d.drafts[0].manage : null;
    if (!m || m.action !== e.manage) return `${got}${m ? `:${m.action}` : ''}`;
    if (e.target && m.target !== e.target) return `${got} target=${m.target}`;
    if (e.value && m.value !== e.value) return `${got} value=${m.value}`;
    if (e.query && m.query.toLowerCase() !== e.query) return `${got} query=${m.query}`;
    return '';
  }
  if (e.open) return d.type === 'open' && d.page === e.open ? '' : `${got}${d.type === 'open' ? `:${d.page}` : ''}`;
  if (e.undo) return d.type === 'undo' ? '' : got;
  if (e.instant) return d.type === 'instant' && d.answer.intent === e.instant ? '' : got;
  if (e.off) return d.type === 'off' && d.module === e.off ? '' : got;
  if (e.clarify) return d.type === 'clarify' ? '' : got;
  // Safety and small talk: a fixed reply of this kind (decide.ts)
  if (e.type) return d.type === e.type ? '' : got;
  if (e.model) return d.type === 'model' ? '' : got;
  if (e.tools) return d.type === 'model' && e.tools.every((t) => d.tools.includes(t)) ? '' : got;
  return 'bad expectation';
}

test('Alphi phrase test set', () => {
  const misses = [];
  const todoDone = [];
  let todo = 0;
  for (const p of PHRASES) {
    const why = check(p);
    if (p.todo) {
      todo += 1;
      if (!why) todoDone.push(p.text);
      if (process.env.SHOW_TODO) console.log('TODO', p.text, '→', why || 'ok');
      continue;
    }
    if (why) misses.push(`  "${p.text}" → ${why}`);
  }
  const live = PHRASES.length - todo;
  console.log(`Alphi phrases: ${live - misses.length}/${live} right; ${todo} planned for later phases (${todoDone.length} already work)`);
  assert.deepEqual(misses, [], `Wrong:\n${misses.join('\n')}`);
});

test('instant answers say the right facts', () => {
  const a = (q, profile = 'pregnant', lang = 'en') => instantAnswer(q, SNAPS[profile], ctx(lang)).text;

  const next = a('when is my next dose?');
  // 11:00 Iron was due before 13:00 and isn't marked; the next is Calpol for Aarav at 20:00
  assert.match(next, /Next dose:\*\* 20:00 today/);
  assert.match(next, /Aarav:\*\* Calpol · 5 ml/, 'child name is looked up fresh, not the stored one');
  assert.match(next, /Not marked yet today/);
  assert.match(next, /Iron \(100 mg\).*11:00/);

  const today = a("today's medicines");
  assert.match(today, /1 of 4 done/);
  assert.match(today, /Folic Acid \(5 mg\).*Taken/);

  const appt = a('when is my next appointment?');
  assert.match(appt, /26-12-2026 at 10:30/);
  assert.match(appt, /Dr Shah, City Clinic/);

  // LMP 29-09-2026 to 17-12-2026 is 79 days: 11 weeks 2 days
  assert.match(a('how many weeks pregnant am I?'), /11 weeks 2 days/);
  assert.match(a('मैं कितने हफ्ते की प्रेग्नेंट हूँ?', 'pregnant', 'hi'), /11 हफ्ते 2 दिन/);

  const vax = a('which vaccine is due next?');
  assert.match(vax, /Overdue: OPV 1/);
  assert.match(vax, /Next: Penta 2 on 29-12-2026 \(in 12 days\)/);

  const cycle = a('when is my next period?', 'period');
  assert.match(cycle, /day 3/);
  assert.match(cycle, /Next period \(estimate\): 12-01-2027, in 26 days/);
  // Pregnant: no period estimate
  assert.match(instantAnswer('when is my next period?', pregnantSnap, ctx()).text, /paused/);
});

test('every instant chip is answered instantly, in all three languages', () => {
  const chips = { qpi_nextDose: 'nextDose', qpi_today: 'todayMeds', qpi_nextAppt: 'nextAppointment', qpi_pregWeek: 'pregnancyWeek', qpi_nextPeriod: 'nextPeriod', qpi_vaccine: 'vaccineDue' };
  for (const lang of ['en', 'hi', 'mr']) {
    for (const [key, intent] of Object.entries(chips)) assert.equal(instantIntent(ai(lang, key)), intent, `${lang} ${key}`);
  }
});

test('a long chat starts a fresh model conversation before it overflows', async () => {
  const created = [];
  const sent = [];
  let listener = null;
  const engine = {
    async createSession() {
      created.push(1);
      return `s${created.length}`;
    },
    async sendMessage(id, text) {
      sent.push({ id, text });
      // Answers at once with a long reply
      setTimeout(() => {
        // A long, non-repeating answer (a repeating one is cut short as a loop)
        listener.onToken(id, Array.from({ length: 120 }, (_, k) => `word${k}`).join(' '));
        listener.onComplete(id, 'stop');
      }, 0);
    },
    async sendToolResponses() {},
    async cancelGeneration() {},
    async destroySession() {},
    subscribe(ev) {
      listener = ev;
      return () => {};
    },
  };
  const session = new CareChatSession(engine, {
    toolMode: 'native',
    replyLanguage: 'Reply in English.',
    loadSnapshot: async () => pregnantSnap,
    today: () => TODAY,
    maxTokens: 3072,
  });
  const cb = { onText() {}, onActivity() {} };
  for (let i = 0; i < 6; i += 1) await session.send(`question number ${i} about my iron`, cb);
  assert.ok(created.length >= 2, `started ${created.length} conversation(s)`);
  // The fresh one carries the previous question and answer
  const fresh = sent.find((m) => m.id === 's2');
  assert.match(fresh.text, /Earlier in this chat the user asked: "question number \d about my iron"/);
  assert.ok(estimateTokens('नमस्ते') > estimateTokens('hello'), 'Devanagari counts heavier');
});

test('photo instruction goes to the medicine it names', async () => {
  const { applyScanInstruction, parseTextToDrafts } = await import('../src/ai/actions/draftParser.ts');
  const scan = 'Tab Iron 100 mg\nTab Calcium 500 mg\nTab Folic Acid 5 mg';
  const base = parseTextToDrafts(scan, 'scan', TODAY, { intent: 'medicines' });
  const meds = (ds) => Object.fromEntries(ds.filter((d) => d.kind === 'medicine').map((d) => [d.medicine.medicineName.toLowerCase().split(' ')[0], d.medicine]));
  assert.ok(Object.keys(meds(base)).length >= 3, 'three medicines read');
  const one = meds(applyScanInstruction(base, 'only the iron tablet for 2 weeks', TODAY));
  assert.equal(diffDays(one.iron.startDate, one.iron.endDate) + 1, 14);
  assert.notEqual(diffDays(one.calcium.startDate, one.calcium.endDate) + 1, 14);
  const split = meds(applyScanInstruction(base, 'iron for 10 days; calcium at night after food, rest morning', TODAY));
  assert.equal(diffDays(split.iron.startDate, split.iron.endDate) + 1, 10);
  assert.equal(split.calcium.foodInstruction, 'after_food');
  assert.deepEqual(split.calcium.reminderTimes, ['21:00']);
  assert.deepEqual(split.folic.reminderTimes, ['08:00']);
  // No medicine named: every card gets it, as before
  const all = meds(applyScanInstruction(base, '2 weeks morning and night after food', TODAY));
  for (const m of Object.values(all)) assert.equal(m.reminderTimes.length, 2);
});

test('manage commands find their words in Hindi, Marathi and Hinglish', async () => {
  const { parseManage, parseOpen, isUndo } = await import('../src/ai/actions/manageParser.ts');
  assert.equal(parseManage('should I stop iron?'), null);
  assert.equal(parseManage('add iron at 9 am'), null);
  assert.equal(parseManage('stop notifications at night'), null);
  assert.equal(parseManage('cancel the visit with dr mehta').manage.target, 'appointment');
  assert.equal(parseManage('pause my appointment').manage.action, 'cancel');
  assert.equal(parseManage('snooze for 500 minutes').manage.value, '240');
  assert.equal(parseOpen('open my next dose'), null);
  assert.equal(parseOpen('दवाइयाँ खोलो'), 'medList');
  assert.equal(isUndo('undo that'), true);
  assert.equal(isUndo('undo my iron'), false);
});

test('model rewrite turns a missed action into a normal confirm card', async () => {
  const { rewriteAsCommand, soundsLikeAction } = await import('../src/ai/chat/commandRewrite.ts');
  assert.equal(soundsLikeAction("I'll be taking iron twice from Monday"), true);
  assert.equal(soundsLikeAction('doctor said calcium 500 after lunch'), true);
  assert.equal(soundsLikeAction('should I start iron?'), false);
  assert.equal(soundsLikeAction('how is my baby growing'), false);
  const fake = (reply) => {
    let ev = null;
    const destroyed = [];
    return {
      destroyed,
      createSession: async () => 's1',
      sendMessage: async (id) => {
        setTimeout(() => {
          for (const w of reply.split(/(\s+)/)) ev.onToken(id, w);
          ev.onComplete(id, 'stop');
        }, 5);
      },
      sendToolResponses: async () => {},
      cancelGeneration: async () => {},
      destroySession: async (id) => destroyed.push(id),
      subscribe: (e) => ((ev = e), () => (ev = null)),
    };
  };
  const e1 = fake('add iron twice daily from monday');
  const cmd = await rewriteAsCommand(e1, "I'll be taking iron twice from Monday", TODAY);
  assert.equal(cmd, 'add iron twice daily from monday');
  assert.deepEqual(e1.destroyed, ['s1']);
  const d = decideMessage(cmd, { source: 'chat', snapshot: SNAPS.pregnant, profile: PROFILES.pregnant, ctx: ctx() });
  assert.equal(d.type, 'drafts');
  assert.equal(d.drafts[0].kind, 'medicine');
  assert.equal(d.drafts[0].medicine.frequencyType, 'twice_daily');
  assert.equal(await rewriteAsCommand(fake('NONE'), 'hello there', TODAY), '');
  // A model that never answers is given up on
  const silent = { ...fake(''), sendMessage: async () => {} };
  assert.equal(await rewriteAsCommand(silent, 'start iron', TODAY, 50), '');
});

test('every action in the registry is made by its examples', async () => {
  const { ALPHI_ACTIONS } = await import('../src/ai/actions/registry.ts');
  const wrong = [];
  for (const a of ALPHI_ACTIONS) {
    for (const ex of a.examples) {
      let d = decideMessage(ex, { source: 'chat', snapshot: SNAPS.pregnant, profile: PROFILES.pregnant, ctx: ctx() });
      // Period actions are off in pregnancy: tried with the period profile
      if (d.type === 'off') d = decideMessage(ex, { source: 'chat', snapshot: SNAPS.period, profile: PROFILES.period, ctx: ctx() });
      const kind = d.type === 'drafts' ? d.drafts[0].kind : d.type;
      const ok = kind === a.kind && (!a.manage || d.drafts[0].manage?.action === a.manage);
      if (!ok) wrong.push(`${a.id}: "${ex}" → ${kind}${d.type === 'drafts' && d.drafts[0].manage ? `:${d.drafts[0].manage.action}` : ''}`);
    }
  }
  assert.deepEqual(wrong, []);
});
