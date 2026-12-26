import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignChildOwner, extractDate, isSaveRequest, parseTextToDrafts, scanDedupeKey } from '../src/ai/actions/draftParser.ts';
import { answerAsk, buildQuestion } from '../src/ai/actions/draftQuestions.ts';
import { durationDays } from '../src/ai/actions/numberWords.ts';
import { parseManage } from '../src/ai/actions/manageParser.ts';
import { medicineBodyFromDraft } from '../src/ai/actions/saveMedicines.ts';
import { PAST_ONLY_KINDS } from '../src/ai/actions/draftTypes.ts';

const TODAY = '2026-12-17'; // a Thursday
const med = (q) => {
  const [d] = parseTextToDrafts(q, 'chat', TODAY);
  assert.equal(d?.kind, 'medicine', q);
  return d.medicine;
};

test('1. weekly and alternate-day medicines are not daily', () => {
  const vd = med('add vitamin d3 60000 iu once a week for 8 weeks');
  assert.equal(vd.frequencyType, 'once_a_week');
  assert.equal(vd.medicineName.toLowerCase(), 'vitamin d3');
  assert.equal(vd.endDate, '2027-02-10'); // 56 days
  assert.equal(medicineBodyFromDraft(vd).frequencyType, 'once_a_week');
  for (const q of ['add folic acid every alternate day', 'add folic acid on alternate days', 'add folic acid every other day']) {
    const m = med(q);
    assert.equal(m.frequencyType, 'alternate_days', q);
    assert.equal(m.medicineName.toLowerCase(), 'folic acid', q);
  }
  assert.equal(med('आयरन की गोली हफ्ते में एक बार जोड़ो').frequencyType, 'once_a_week');
  assert.equal(med('आयरन की गोली एक दिन छोड़कर जोड़ो').frequencyType, 'alternate_days');
  assert.equal(med('आयर्न गोळी आठवड्यातून एकदा जोडा').frequencyType, 'once_a_week');
  assert.equal(med('आयर्न गोळी दिवसाआड जोडा').frequencyType, 'alternate_days');
  const every10 = med('add vitamin b12 tablet every 10 days');
  assert.equal(every10.frequencyType, 'custom_alternate_day_interval');
  assert.deepEqual(medicineBodyFromDraft(every10).frequencyConfig, { intervalDays: 10 });
  // "every 2 days" is not a 2-day course
  assert.equal(durationDays('every 2 days for 10 days'), 10);
  // Several days a week: asked, never saved as daily
  const [tw] = parseTextToDrafts('add iron tablet twice a week', 'chat', TODAY);
  assert.equal(tw.asks[0].key, 'medFreq');
  assert.notEqual(tw.medicine.frequencyType, 'twice_daily');
  const picked = answerAsk(tw, 'alternate_days');
  assert.equal(picked.medicine.frequencyType, 'alternate_days');
  const q = buildQuestion(tw, tw.asks[0], 'en', (x) => x, TODAY);
  assert.ok(q.options.some((o) => o.value === 'once_a_week'));
  // Picking a time keeps a weekly medicine weekly
  const [wk] = parseTextToDrafts('add vitamin d3 60000 iu once a week', 'chat', TODAY);
  const timed = answerAsk({ ...wk, asks: [{ key: 'medTimes' }] }, '08:00');
  assert.equal(timed.medicine.frequencyType, 'once_a_week');
});

test('2. a fraction before a dose unit is a quantity, not a date', () => {
  const m = med('add thyronorm 25 mcg 1/2 tablet daily at 7 am');
  assert.equal(m.startDate, TODAY);
  assert.equal(m.quantityValue, '0.5');
  assert.equal(m.medicineName.toLowerCase(), 'thyronorm');
  assert.equal(extractDate('1/2 tablet daily', TODAY, 'future'), null);
  assert.equal(extractDate('on 12/12', TODAY, 'past'), '2026-12-12');
});

test('3. the dose amount is read', () => {
  assert.equal(med('add calcium 2 tablets twice daily').quantityValue, '2');
  const syrup = med('add calpol syrup 5 ml at 8 pm');
  assert.equal(syrup.quantityValue, '5');
  assert.equal(syrup.quantityUnit, 'ml');
  assert.equal(syrup.strength, '');
  assert.equal(syrup.medicineName.toLowerCase(), 'calpol');
  assert.equal(med('add calpol syrup 120 mg/5 ml 5 ml at 8 pm').strength, '120 mg');
  assert.equal(med('add thyronorm half tablet at 7 am').quantityValue, '0.5');
  assert.equal(med('add thyronorm half tablet at 7 am').medicineName.toLowerCase(), 'thyronorm');
  const mr = med('थायरोनॉर्म आधी गोळी सकाळी जोडा');
  assert.equal(mr.quantityValue, '0.5');
  assert.equal(mr.medicineName, 'थायरोनॉर्म');
  assert.equal(med('थायरोनॉर्म आधा गोली सुबह जोड़ो').quantityValue, '0.5');
  assert.equal(med('add iron tablet at 9 pm').quantityValue, '1');
});

test('4. a start offset is not the course length', () => {
  const m = med('add progesterone 200 mg at bedtime for 2 weeks starting in 3 days');
  assert.equal(m.startDate, '2026-12-20');
  assert.equal(m.endDate, '2027-01-02'); // 14 days from the 20th
  assert.equal(m.medicineName.toLowerCase(), 'progesterone');
  const t = med('add iron 100 mg at 9 pm for 10 days from tomorrow');
  assert.equal(t.startDate, '2026-12-18');
  assert.equal(t.endDate, '2026-12-27');
  assert.equal(t.medicineName.toLowerCase(), 'iron');
  const j = med('add iron 100 mg at 9 pm for 5 days from 1 jan');
  assert.equal(j.startDate, '2027-01-01');
  assert.equal(j.medicineName.toLowerCase(), 'iron');
  assert.equal(durationDays('for 2 weeks starting in 3 days'), 14);
  assert.equal(durationDays('3 din baad se 5 din tak'), 5);
});

test('5. two strengths of one medicine on a scan stay two cards', () => {
  const drafts = parseTextToDrafts('Tab Progesterone 200 mg 1-0-0\nTab Progesterone 100 mg 0-0-1', 'scan', TODAY);
  assert.equal(drafts.filter((d) => d.kind === 'medicine').length, 2);
  assert.notEqual(scanDedupeKey(drafts[0]), scanDedupeKey(drafts[1]));
  // The same row read twice is still one card
  const twice = parseTextToDrafts('Tab Folvite 5 mg OD\nTab Folvite 5 mg OD', 'scan', TODAY);
  assert.equal(twice.filter((d) => d.kind === 'medicine').length, 1);
  // A repeat without a strength fills the card in
  const fill = parseTextToDrafts('Tab Folvite OD\nTab Folvite 5 mg OD', 'scan', TODAY);
  assert.equal(fill.length, 1);
  assert.equal(fill[0].medicine.strength, '5 mg');
});

test('9. the vaccine date answer is saved', () => {
  const [v] = parseTextToDrafts('Aarav got BCG', 'chat', TODAY);
  assert.equal(v.kind, 'vaccine');
  const answered = answerAsk({ ...v, asks: [{ key: 'date' }] }, '2026-12-16');
  assert.equal(answered.vaccine.actualDate, '2026-12-16');
});

test('10. "for my son" picks her only child, and asks when she has several', () => {
  const drafts = parseTextToDrafts('add calpol syrup 5 ml for my son', 'chat', TODAY);
  const one = assignChildOwner(drafts, 'add calpol syrup 5 ml for my son', [{ id: 'c1', name: 'Aarav' }]);
  assert.equal(one[0].medicine.forMemberType, 'child');
  assert.equal(one[0].medicine.forMemberId, 'c1');
  assert.equal(one[0].medicine.medicineName.toLowerCase(), 'calpol');
  const hi = 'मेरे बेटे के लिए कैलपोल सिरप 5 ml जोड़ो';
  const hiOne = assignChildOwner(parseTextToDrafts(hi, 'chat', TODAY), hi, [{ id: 'c1', name: 'Aarav' }]);
  assert.equal(hiOne[0].medicine.forMemberId, 'c1');
  assert.ok(!/बेट|मेरे/.test(hiOne[0].medicine.medicineName), hiOne[0].medicine.medicineName);
  const many = assignChildOwner(drafts, 'add calpol syrup 5 ml for my son', [
    { id: 'c1', name: 'Aarav' },
    { id: 'c2', name: 'Riya' },
  ]);
  assert.equal(many[0].medicine.forMemberType, 'self');
  assert.equal(many[0].asks[0].key, 'medOwner');
  const picked = answerAsk(many[0], 'c2|Riya');
  assert.equal(picked.medicine.forMemberId, 'c2');
  assert.equal(picked.medicine.forMemberType, 'child');
  // No children: nothing changes
  assert.equal(assignChildOwner(drafts, 'add calpol for my son', [])[0].medicine.forMemberType, 'self');
});

test('11. dose logging in Hindi and Marathi, several medicines, missed and skipped', () => {
  const hi = parseTextToDrafts('मैंने आयरन की गोली ली', 'chat', TODAY);
  assert.equal(isSaveRequest('मैंने आयरन की गोली ली'), true);
  assert.equal(hi.length, 1);
  assert.equal(hi[0].kind, 'dose');
  assert.equal(hi[0].dose.medicineName, 'iron');
  assert.equal(hi[0].dose.action, 'taken');
  const mr = parseTextToDrafts('मी आयर्न घेतली', 'chat', TODAY);
  assert.equal(mr[0].kind, 'dose');
  assert.equal(mr[0].dose.medicineName, 'iron');
  const two = parseTextToDrafts('I took iron and folic acid', 'chat', TODAY);
  assert.deepEqual(two.map((d) => d.dose.medicineName), ['iron', 'folic acid']);
  const forgot = parseTextToDrafts('I forgot iron yesterday', 'chat', TODAY);
  assert.equal(forgot[0].kind, 'dose');
  assert.equal(forgot[0].dose.action, 'skip');
  assert.equal(forgot[0].dose.date, '2026-12-16');
  assert.equal(forgot[0].dose.medicineName, 'iron');
  const didnt = parseTextToDrafts("I didn't take iron today", 'chat', TODAY);
  assert.equal(didnt[0].kind, 'dose');
  assert.equal(didnt[0].dose.action, 'skip');
  assert.equal(didnt[0].dose.date, undefined);
  assert.equal(didnt[0].dose.medicineName, 'iron');
  assert.equal(parseTextToDrafts("I haven't taken calcium", 'chat', TODAY)[0].dose.action, 'skip');
  assert.equal(parseTextToDrafts('मैंने आज आयरन नहीं ली', 'chat', TODAY)[0].dose.action, 'skip');
  assert.equal(parseTextToDrafts('मी आयर्न घेतली नाही', 'chat', TODAY)[0].dose.action, 'skip');
});

test('12. a bare command word makes no card', () => {
  for (const q of ['add', 'save', 'add it', 'जोड़ो', 'add note']) assert.deepEqual(parseTextToDrafts(q, 'chat', TODAY), [], q);
});

test('13. stop, cancel and delete need an object', () => {
  for (const q of ['stop', 'stop it', 'cancel', 'delete', 'delete everything', 'delete all', 'stop now', 'सब हटाओ']) {
    assert.equal(parseManage(q, TODAY), null, q);
    assert.deepEqual(parseTextToDrafts(q, 'chat', TODAY), [], q);
  }
  assert.equal(parseManage('delete paracetamol', TODAY)?.manage.query, 'paracetamol');
  assert.equal(parseManage('pause my medicine', TODAY)?.manage.action, 'pause');
  assert.equal(parseManage('cancel my appointment', TODAY)?.manage.target, 'appointment');
  assert.equal(parseManage('stop iron', TODAY)?.manage.query, 'iron');
});

test('14. past-only kinds include dose taken', () => {
  for (const k of ['period', 'health', 'dailyLog', 'vaccine', 'dose']) assert.ok(PAST_ONLY_KINDS.includes(k), k);
  assert.ok(!PAST_ONLY_KINDS.includes('appointment'));
});
