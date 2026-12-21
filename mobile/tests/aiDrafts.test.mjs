import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractDate, isSaveRequest, parseTextToDrafts } from '../src/ai/actions/draftParser.ts';
import { executeToolSafely, getPregnancyProgress, searchNotes, toHealthSnapshot } from '../src/ai/tools/healthTools.ts';
import { routeQuestion } from '../src/ai/chat/router.ts';

const TODAY = '2026-12-17'; // a Thursday

test('questions are not save requests', () => {
  for (const q of [
    'what is my medicine schedule today',
    'how many periods did I record',
    'show my notes',
    'can you remind me which tablets I take?',
    'my medicine schedule today',
    'मेरी दवा कब लेनी है',
    'माझी पाळी कधी येईल',
  ]) {
    assert.equal(isSaveRequest(q), false, q);
    assert.deepEqual(parseTextToDrafts(q, 'chat', TODAY), [], q);
  }
});

test('commands are save requests, English, Hindi and Marathi', () => {
  for (const q of ['add folic acid 5 mg at 9 am', 'please log my period', 'can you add a note: ask about cramps', 'आज पीरियड शुरू हुआ, जोड़ो', 'दवा लिख दो', 'नोंद करा डोकेदुखी आहे']) {
    assert.equal(isSaveRequest(q), true, q);
  }
});

test('medicine draft gets a clean name and times', () => {
  const [d] = parseTextToDrafts('remind me to take folic acid 5 mg twice daily after food at 9 am and 9 pm', 'chat', TODAY);
  assert.equal(d.kind, 'medicine');
  assert.equal(d.medicine.medicineName, 'folic acid');
  assert.equal(d.medicine.strength, '5 mg');
  assert.deepEqual(d.medicine.reminderTimes, ['09:00', '21:00']);
  assert.equal(d.medicine.frequencyType, 'twice_daily');
  assert.equal(d.medicine.foodInstruction, 'after_food');
});

test('dates are read from words', () => {
  assert.equal(extractDate('period started yesterday', TODAY, 'past'), '2026-12-16');
  assert.equal(extractDate('3 days ago', TODAY, 'past'), '2026-12-14');
  assert.equal(extractDate('on monday', TODAY, 'past'), '2026-12-14');
  assert.equal(extractDate('on monday', TODAY, 'future'), '2026-12-21');
  assert.equal(extractDate('20 december', TODAY, 'past'), '2025-12-20');
  assert.equal(extractDate('jan 5', TODAY, 'future'), '2027-01-05');
  assert.equal(extractDate('15/03/2026', TODAY, 'past'), '2026-03-15');
  assert.equal(extractDate('कल पीरियड आया', TODAY, 'past'), '2026-12-16');
  assert.equal(extractDate('I sat down to rest', TODAY, 'past'), null);

  const [p] = parseTextToDrafts('log my period, started yesterday, heavy flow with cramps', 'chat', TODAY);
  assert.equal(p.kind, 'period');
  assert.equal(p.period.startDate, '2026-12-16');
  assert.equal(p.period.flowIntensity, 'heavy');
  assert.deepEqual(p.period.symptoms, ['cramps']);
});

test('appointment draft: doctor, date and time; missing ones are flagged', () => {
  const [a] = parseTextToDrafts('add appointment with dr mehta tomorrow at 11 am', 'chat', TODAY);
  assert.equal(a.kind, 'appointment');
  assert.equal(a.appointment.doctorName, 'mehta');
  assert.equal(a.appointment.appointmentDate, '2026-12-18');
  assert.equal(a.appointment.appointmentTime, '11:00');
  const [b] = parseTextToDrafts('add appointment next friday', 'chat', TODAY);
  assert.deepEqual(b.warnings, ['missing_doctor', 'missing_time']);
  assert.equal(b.appointment.appointmentTime, '');
});

test('notes and vitals stay within server limits', () => {
  const long = 'add period ' + 'x'.repeat(900);
  assert.ok(parseTextToDrafts(long, 'chat', TODAY)[0].period.notes.length <= 500);
  const [v] = parseTextToDrafts('log bp 120/80 and weight 62 kg', 'chat', TODAY);
  assert.equal(v.kind, 'health');
  assert.equal(v.health.bloodPressure, '120/80');
  assert.equal(v.health.weightKg, '62');
  const [n] = parseTextToDrafts('add a note: ask doctor about cramps', 'chat', TODAY);
  assert.equal(n.kind, 'note');
  assert.equal(n.note.content, 'ask doctor about cramps');
  assert.equal(n.note.category, 'doctor_visit');
});

// Server backup shape: flat tables, camelCase columns
const serverBackup = {
  pregnancies: [{ id: 'p1', isActive: true, lmpDate: '2026-08-01', motherHealthRecords: [] }],
  motherHealthRecords: [
    { id: 'h1', recordDate: '2026-10-01', weightKg: '60', bloodPressure: '110/70', notes: 'felt dizzy after walk' },
    { id: 'h2', recordDate: '2026-12-10', weightKg: '64.5', bloodPressure: '118/76' },
  ],
  careNotes: [{ id: 'n1', noteDate: '2026-12-15', category: 'doctor_visit', title: '', content: 'Ask about iron dose' }],
};

test('Alphi reads notes and vitals saved from chat or other pages', () => {
  const s = toHealthSnapshot(serverBackup);
  assert.equal(searchNotes(s, { keyword: 'iron' }).totalMatches, 1);
  assert.equal(searchNotes(s, { keyword: 'dizzy' }).totalMatches, 1);
  const preg = getPregnancyProgress(s, {}, TODAY);
  assert.equal(preg.weight.latestKg, 64.5);
  assert.equal(preg.weight.changeKg, 4.5);
  assert.equal(preg.latestVitals.bloodPressure, '118/76');

  const noPreg = toHealthSnapshot({ ...serverBackup, pregnancies: [] });
  const r = JSON.parse(executeToolSafely(noPreg, 'getHealthRecords', '{}', TODAY));
  assert.equal(r.readingsLogged, 2);
  assert.equal(r.readings[0].weightKg, 64.5);
  assert.deepEqual(routeQuestion('what is my weight', noPreg).map((c) => c.name), ['getHealthRecords']);
});

test('review fixes: questions, BP vs dates, messy names, bill lines', () => {
  assert.deepEqual(parseTextToDrafts('Can you remind me why folic acid medicine is needed?', 'chat', TODAY), []);
  assert.equal(isSaveRequest('can you remind me to take iron at 9 pm?'), true);

  const [a] = parseTextToDrafts('add appointment with Dr Shah on 12/12 at 10 am', 'chat', TODAY);
  assert.equal(a.kind, 'appointment');
  assert.equal(a.appointment.appointmentDate, '2027-12-12');
  assert.equal(a.appointment.appointmentTime, '10:00');
  assert.equal(extractDate('take 1-1-1 after food', TODAY, 'future'), null);
  assert.equal(parseTextToDrafts('log weight 62.5 kg', 'chat', TODAY)[0].health.date, TODAY);

  const [m] = parseTextToDrafts('add medicine Doxinate 10 mg at 9 pm, I feel nausea', 'chat', TODAY);
  assert.equal(m.kind, 'medicine');
  assert.equal(m.medicine.medicineName, 'Doxinate');
  assert.deepEqual(m.medicine.reminderTimes, ['21:00']);

  const bill = parseTextToDrafts(
    'City Pharmacy\nInvoice Date 10/12/2026\nTab Ferrous Ascorbate 100mg 1-0-1  Rs. 120\nCap Omez 20mg Exp Date 05/27\nTab Dolo 650 mg 1-0-1 x 5 days\nTotal Rs. 400',
    'scan',
    TODAY
  );
  assert.deepEqual(bill.map((d) => d.medicine.medicineName), ['Ferrous Ascorbate', 'Omez', 'Dolo']);
  assert.equal(bill[2].medicine.endDate, '2026-12-21');
});

test('medicine timing from times of day, frequency and Hindi phrasing', () => {
  const [a] = parseTextToDrafts('add folic acid 5 mg morning and night after food', 'chat', TODAY);
  assert.equal(a.medicine.medicineName, 'folic acid');
  assert.deepEqual(a.medicine.reminderTimes, ['08:00', '21:00']);
  assert.equal(a.medicine.frequencyType, 'twice_daily');
  assert.equal(a.medicine.foodInstruction, 'after_food');
  assert.equal(a.warnings, undefined);

  const [b] = parseTextToDrafts('add Dolo 650 tablet 1-0-1 for 5 days', 'chat', TODAY);
  assert.equal(b.medicine.medicineName, 'Dolo');
  assert.deepEqual(b.medicine.reminderTimes, ['08:00', '21:00']);
  assert.equal(b.medicine.frequencyType, 'twice_daily');

  const [c] = parseTextToDrafts('add iron tablet thrice daily', 'chat', TODAY);
  assert.deepEqual(c.medicine.reminderTimes, ['08:00', '14:00', '21:00']);
  assert.equal(c.medicine.frequencyType, 'three_times_daily');

  const [d] = parseTextToDrafts('आयरन की गोली सुबह खाली पेट जोड़ो', 'chat', TODAY);
  assert.equal(d.medicine.medicineName, 'आयरन');
  assert.deepEqual(d.medicine.reminderTimes, ['08:00']);
  assert.equal(d.medicine.foodInstruction, 'before_food');

  const [e] = parseTextToDrafts('add calcium daily', 'chat', TODAY);
  assert.deepEqual(e.medicine.reminderTimes, []);
  assert.deepEqual(e.warnings, ['missing_time']);
});

test('asks instead of assuming, then applies the answers', async () => {
  const { answerAsk } = await import('../src/ai/actions/draftQuestions.ts');
  const [m] = parseTextToDrafts('add folic acid 5 mg', 'chat', TODAY);
  assert.deepEqual(m.asks.map((a) => a.key), ['medTimes', 'medFood', 'medDays']);
  let d = answerAsk(m, '08:00,21:00');
  assert.equal(d.medicine.frequencyType, 'twice_daily');
  assert.deepEqual(d.medicine.reminderTimes, ['08:00', '21:00']);
  d = answerAsk(d, null); // skip food
  assert.equal(d.medicine.foodInstruction, 'no_instruction');
  d = answerAsk(d, '7');
  assert.equal(d.medicine.endDate, '2026-12-23');
  assert.equal(d.asks.length, 0);

  const [full] = parseTextToDrafts('add iron 100 mg at 9 pm after food for 10 days', 'chat', TODAY);
  assert.deepEqual(full.asks, []);

  const [a] = parseTextToDrafts('add appointment with Dr Shah tomorrow at 10 am', 'chat', TODAY);
  assert.deepEqual(a.asks, []);
  const [a2] = parseTextToDrafts('book an appointment', 'chat', TODAY);
  assert.deepEqual(a2.asks.map((x) => x.key), ['apptDoctor', 'date', 'apptTime']);
});

test('daily log, doctor contact and dose drafts', () => {
  const [w] = parseTextToDrafts('log 8 glasses of water', 'chat', TODAY);
  assert.equal(w.kind, 'dailyLog');
  assert.equal(w.dailyLog.waterGlasses, '8');
  assert.deepEqual(w.asks.map((x) => x.key), ['date']);
  const [sl] = parseTextToDrafts('log sleep 7.5 hours last night', 'chat', TODAY);
  assert.equal(sl.dailyLog.sleepHours, '7.5');
  assert.equal(sl.dailyLog.date, '2026-12-16');

  const [doc] = parseTextToDrafts('add doctor Dr Mehta gynecologist 9876543210', 'chat', TODAY);
  assert.equal(doc.kind, 'doctor');
  assert.equal(doc.doctor.doctorName, 'Mehta');
  assert.equal(doc.doctor.specialty, 'Gynecologist');
  assert.equal(doc.doctor.phone, '9876543210');
  assert.deepEqual(doc.asks, []);

  assert.equal(isSaveRequest('I took my iron tablet'), true);
  const [dose] = parseTextToDrafts('I took my iron tablet', 'chat', TODAY);
  assert.equal(dose.kind, 'dose');
  assert.equal(dose.dose.action, 'taken');
  assert.match(dose.dose.medicineName, /iron/i);
  const [skip] = parseTextToDrafts('skipped progesterone today', 'chat', TODAY);
  assert.equal(skip.dose.action, 'skip');

  // A missed period is not a medicine dose
  const [p] = parseTextToDrafts('add note: missed my period this month', 'chat', TODAY);
  assert.notEqual(p.kind, 'dose');
});

test('new lookups: daily log, doctors and routing', () => {
  const s = toHealthSnapshot({
    dailyLogs: [
      { date: '2026-12-17', sleepHours: 7, waterGlasses: 8 },
      { date: '2026-12-16', sleepHours: 6 },
    ],
    doctorContacts: [{ doctorName: 'Mehta', specialty: 'Gynecologist', phone: '9876543210' }],
  });
  const log = JSON.parse(executeToolSafely(s, 'getDailyLog', '{"days":7}', TODAY));
  assert.equal(log.avgSleepHours, 6.5);
  assert.equal(log.today.waterGlasses, 8);
  const docs = JSON.parse(executeToolSafely(s, 'getDoctors', '{"name":"dr mehta"}', TODAY));
  assert.equal(docs.doctors[0].phone, '9876543210');
  assert.ok(routeQuestion('how did I sleep this week', s).some((c) => c.name === 'getDailyLog'));
  assert.ok(routeQuestion("what is Dr Mehta's number", s).some((c) => c.name === 'getDoctors'));
  assert.ok(routeQuestion('what is coming up this month', s).some((c) => c.name === 'getUpcoming'));
});

test('edits, vaccines, family and redirects', async () => {
  const { answerAsk } = await import('../src/ai/actions/draftQuestions.ts');
  const [e] = parseTextToDrafts('change my iron time to 9 pm', 'chat', TODAY);
  assert.equal(e.kind, 'edit');
  assert.equal(e.edit.target, 'medicine');
  assert.equal(e.edit.changes.times, '21:00');
  assert.match(e.edit.query, /iron/i);
  assert.deepEqual(e.asks.map((a) => a.key), ['editWhich']);

  const [r] = parseTextToDrafts('reschedule my appointment with Dr Shah to tomorrow at 11 am', 'chat', TODAY);
  assert.equal(r.edit.target, 'appointment');
  assert.equal(r.edit.changes.date, '2026-12-18');
  assert.equal(r.edit.changes.time, '11:00');

  // Nothing said about what to change: asked as field, then value
  const [blank] = parseTextToDrafts('edit folic acid', 'chat', TODAY);
  assert.deepEqual(blank.asks.map((a) => a.key), ['editWhich', 'editField', 'editValue']);
  let b = answerAsk({ ...blank, asks: blank.asks.slice(1) }, 'food');
  b = answerAsk(b, 'after_food');
  assert.equal(b.edit.changes.food, 'after_food');

  assert.equal(isSaveRequest('Aarav got his BCG today'), true);
  const [v] = parseTextToDrafts('Aarav got his BCG today', 'chat', TODAY);
  assert.equal(v.kind, 'vaccine');
  assert.deepEqual(v.asks.map((a) => a.key), ['vaxWhich']);

  const { FAMILY_SHARING_ENABLED } = await import('../src/config/features.ts');
  const [f] = parseTextToDrafts('add my mother Sunita to family 9876543210', 'chat', TODAY);
  if (FAMILY_SHARING_ENABLED) {
    assert.equal(f.kind, 'family');
    assert.equal(f.family.name, 'Sunita');
    assert.equal(f.family.relationship, 'Mother');
    assert.deepEqual(f.asks, []);
  } else {
    assert.notEqual(f?.kind, 'family');
  }

  const page = (msg) => parseTextToDrafts(msg, 'chat', TODAY)[0]?.redirect?.page;
  assert.equal(page('delete my iron medicine'), 'medList');
  assert.equal(page('cancel my appointment with Dr Shah'), 'appointments');
  assert.equal(page('add my baby Aarav'), 'children');
  assert.equal(page('change language to Hindi'), 'settings');
  assert.equal(page('edit my period from yesterday'), 'fertility');
  // Ordinary saves are untouched
  assert.equal(parseTextToDrafts('add folic acid for pregnancy at 9 am', 'chat', TODAY)[0].kind, 'medicine');
  assert.equal(parseTextToDrafts('add appointment for scan with Dr Shah tomorrow at 10 am', 'chat', TODAY)[0].kind, 'appointment');
});

test('unclear questions get choices, clear ones do not', async () => {
  const { clarifyQuestion } = await import('../src/ai/chat/clarify.ts');
  const s = toHealthSnapshot({
    medicines: [
      { id: 'm1', medicineName: 'Folvite', status: 'active' },
      { id: 'm2', medicineName: 'Iron', status: 'active' },
    ],
    children: [{ id: 'c1', name: 'Aarav' }, { id: 'c2', name: 'Diya' }],
    periodCycles: [{ startDate: '2026-12-01' }],
    dailyLogs: [{ date: '2026-12-16', sleepHours: 7 }],
  });
  const ask = (q) => clarifyQuestion(q, s, 'en', TODAY);

  const med = ask('when should I take my tablet');
  assert.deepEqual(med.options.map((o) => o.label), ['Folvite', 'Iron', 'All medicines']);
  assert.match(med.options[1].question, /about Iron/);
  assert.equal(ask('when should I take Iron'), null);
  // Routine questions cover every medicine at once: nothing to pick
  for (const q of ['Check my medicine streak', 'Did I take my medicine today?', 'Did I miss my medicine yesterday?', 'Show my medicine list', 'When is my next dose?', 'मेरी दवा की स्ट्रीक']) {
    assert.equal(ask(q), null, q);
  }
  assert.ok(ask('side effects of my medicine'));
  assert.ok(ask('मेरी दवा किसके लिए है'));
  assert.equal(ask('मेरी दवा आज ली?'), null);

  const kid = ask('which vaccines are due');
  assert.deepEqual(kid.options.map((o) => o.label), ['Aarav', 'Diya', 'All children']);
  assert.equal(ask('which vaccines are due for Diya'), null);

  const range = ask('what is my medicine adherence');
  assert.equal(range.title, 'For which time period?');
  assert.equal(ask('what is my medicine adherence this week'), null);

  const topic = ask('how am I doing?');
  assert.ok(topic.options.length >= 3);

  assert.equal(ask('hi'), null);
  assert.equal(ask('what should I eat in the third trimester?'), null);
  assert.equal(ask('is it safe to take paracetamol'), null);
});

test('typed "Other" answers', async () => {
  const { answerAsk } = await import('../src/ai/actions/draftQuestions.ts');
  const [m] = parseTextToDrafts('add iron 100 mg at 9 pm for 10 days', 'chat', TODAY);
  assert.deepEqual(m.asks.map((a) => a.key), ['medFood']);
  assert.equal(answerAsk(m, 'khane ke baad').medicine.foodInstruction, 'after_food');
  const withMilk = answerAsk(m, 'with warm milk');
  assert.equal(withMilk.medicine.foodInstruction, 'no_instruction');
  assert.equal(withMilk.medicine.notes, 'with warm milk');

  const [p] = parseTextToDrafts('log my period today', 'chat', TODAY);
  assert.equal(answerAsk(p, 'quite heavy').period.flowIntensity, 'heavy');
  assert.match(answerAsk(p, 'with clots').period.notes, /with clots/);
});

test('Hindi and Marathi note commands are not kept in the note text', () => {
  const content = (q) => parseTextToDrafts(q, 'chat', '2026-12-21')[0]?.note?.content;
  assert.equal(content('नोंद करा डोकेदुखी आहे'), 'डोकेदुखी आहे');
  assert.equal(content('डोकेदुखी आहे, नोंद करा'), 'डोकेदुखी आहे');
  assert.equal(content('सिरदर्द है नोट करो'), 'सिरदर्द है');
  assert.equal(content('एक नोट जोड़ो: सिरदर्द है'), 'सिरदर्द है');
  assert.equal(content('add a note: ask doctor about cramps'), 'ask doctor about cramps');
});
