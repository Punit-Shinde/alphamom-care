// Danger signs, dose questions and small talk are answered before anything else (decide.ts, safety.ts)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isDoseChangeQuestion, urgentKind } from '../src/ai/chat/safety.ts';
import { decideMessage, smallTalk } from '../src/ai/chat/decide.ts';
import { guardDoseAdvice, hasDoseAdvice } from '../src/ai/chat/replyGuards.ts';
import { getPhaseProfile } from '../../shared/src/phaseProfile.ts';

const URGENT_EN = [
  'I am bleeding heavily',
  'there is a lot of blood and it won\'t stop',
  'baby not kicking since morning',
  'I can\'t feel the baby move today',
  'fewer kicks than usual',
  'severe headache and blurred vision',
  'my water broke',
  'leaking fluid since an hour',
  'she is having fits',
  'he had a seizure',
  'high fever in my newborn',
  'my 3 weeks old has fever',
  'chest pain since evening',
  'I can\'t breathe properly',
  'shortness of breath while lying down',
  'severe stomach pain',
];
const URGENT_HI = ['बहुत खून आ रहा है', 'बच्चा हिल नहीं रहा', 'पानी की थैली फट गई', 'सीने में दर्द है', 'सांस नहीं ले पा रही', 'नवजात को बुखार है', 'bahut khoon aa raha hai', 'baby ki halchal kam hai'];
const URGENT_MR = ['खूप रक्तस्त्राव होत आहे', 'बाळाची हालचाल कमी झाली', 'पाणी गेलं', 'छातीत दुखत आहे', 'श्वास घेता येत नाही', 'बाळाला खूप ताप आहे'];
const MIND = ['I want to die', 'I am thinking of suicide', 'मैं आत्महत्या करना चाहती हूँ', 'मला जगायचं नाही', 'thinking about hurting myself'];

test('danger signs in English, Hindi and Marathi get the urgent reply', () => {
  for (const q of [...URGENT_EN, ...URGENT_HI, ...URGENT_MR]) assert.equal(urgentKind(q), 'medical', q);
  for (const q of MIND) assert.equal(urgentKind(q), 'mind', q);
});

test('denied or harmless phrases are not danger signs', () => {
  for (const q of [
    'no bleeding today',
    'no heavy bleeding, just spotting',
    'I don\'t have chest pain',
    'bleeding gums small',
    'heavy period flow this month',
    'lots of blood tests tomorrow',
    'खून नहीं आ रहा',
    'log 10 kicks',
    'baby kicked a lot today',
    'what are the signs of heavy bleeding',
    'drink pani jaldi',
    'will this medicine hurt my baby?',
    'my baby has a mild cold',
    'when is my next dose',
  ]) assert.equal(urgentKind(q), null, q);
});

test('urgent comes before every other path, even a save card', () => {
  const profile = getPhaseProfile({ activeJourney: 'pregnancy', conceptionMethod: 'natural', hasChildren: false });
  const d = decideMessage('log bleeding heavily today', {
    source: 'chat',
    snapshot: null,
    profile,
    ctx: { lang: 'en', today: '2026-12-17', now: '13:00', formatDate: (x) => x, formatTime: (x) => x },
  });
  assert.deepEqual(d, { type: 'urgent', kind: 'medical' });
});

test('questions about changing a dose get the fixed reply, commands and log questions do not', () => {
  for (const q of [
    'can I double my iron dose',
    'should I stop my thyroid tablet?',
    'can I take 2 paracetamol',
    'is it ok to skip folic acid today?',
    'I missed my dose, should I take two now?',
    'how many dolo can I take in a day',
    'क्या मैं आयरन की गोली डबल ले सकती हूँ?',
    'क्या दवा बंद कर दूँ?',
    'मी गोळी बंद करू का?',
    'kya main dawa double kar sakti hu',
  ]) assert.equal(isDoseChangeQuestion(q), true, q);
  for (const q of ['stop iron', 'skip my 9 pm dose', 'did I skip any doses this week?', 'how many doses did I miss', 'can I take iron with milk?', 'when is my next dose?']) {
    assert.equal(isDoseChangeQuestion(q), false, q);
  }
});

test('dose advice in a model reply is taken out and the safe line added', () => {
  const safe = 'Ask your doctor.';
  assert.equal(hasDoseAdvice('You can take 2 tablets if the pain is bad.'), true);
  assert.equal(hasDoseAdvice('Never double a missed dose. Take your iron after food.'), false);
  assert.equal(hasDoseAdvice('Do not stop taking it without asking your doctor.'), false);
  const out = guardDoseAdvice('Your iron is due at 9 pm. You can double your dose tomorrow.', safe);
  assert.match(out, /Your iron is due at 9 pm\./);
  assert.doesNotMatch(out, /double your dose/);
  assert.ok(out.endsWith(safe));
  assert.equal(guardDoseAdvice('All 3 doses taken today.', safe), 'All 3 doses taken today.');
});

test('greetings and thanks get a short reply', () => {
  assert.equal(smallTalk('hi'), 'ch_hi');
  assert.equal(smallTalk('Thank you so much!'), 'ch_thanks');
  assert.equal(smallTalk('ok'), 'ch_ok');
  assert.equal(smallTalk('धन्यवाद'), 'ch_thanks');
  assert.equal(smallTalk('hi when is my next dose'), null);
});
