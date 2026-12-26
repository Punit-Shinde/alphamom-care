// The model conversation after a bad end, Stop, late events and a closed native session (orchestrator.ts),
// keyword matching on word edges (router.ts) and short follow-ups (clarify.ts)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CareChatSession, ERR_SESSION } from '../src/ai/chat/orchestrator.ts';
import { rewriteAsCommand } from '../src/ai/chat/commandRewrite.ts';
import { questionTopics } from '../src/ai/chat/router.ts';
import { clarifyQuestion } from '../src/ai/chat/clarify.ts';
import { toHealthSnapshot } from '../src/ai/tools/healthTools.ts';

/** A fake engine: each sendMessage runs `script(id, text, n)`, which emits events. */
function fakeEngine(script) {
  const subs = new Set();
  const created = [];
  const destroyed = [];
  let n = 0;
  const engine = {
    emit: {
      token: (id, t) => subs.forEach((s) => s.onToken(id, t)),
      complete: (id) => subs.forEach((s) => s.onComplete(id, 'stop')),
      error: (id, m, c = false) => subs.forEach((s) => s.onError(id, m, c)),
    },
    async createSession() {
      const id = `s${created.length + 1}`;
      created.push(id);
      return id;
    },
    async sendMessage(id, text) {
      n += 1;
      await script(id, text, n, engine.emit);
    },
    async sendToolResponses() {},
    async cancelGeneration() {},
    async destroySession(id) {
      destroyed.push(id);
    },
    subscribe(ev) {
      subs.add(ev);
      return () => subs.delete(ev);
    },
  };
  return { engine, created, destroyed };
}

const snap = toHealthSnapshot({ user: { activeJourney: 'planning' } });
const session = (engine) =>
  new CareChatSession(engine, { toolMode: 'native', replyLanguage: 'Reply in English.', loadSnapshot: async () => snap, today: () => '2026-12-17' });
const cb = (extra = {}) => ({ onText() {}, onActivity() {}, ...extra });

test('an engine error makes the next question start a fresh conversation', async () => {
  const { engine, created } = fakeEngine(async (id, _t, n, emit) => {
    queueMicrotask(() => (n === 1 ? emit.error(id, 'boom') : (emit.token(id, 'Fine.'), emit.complete(id))));
  });
  const s = session(engine);
  const first = await s.send('first', cb());
  assert.equal(first.error, 'boom');
  const second = await s.send('second', cb());
  assert.equal(second.text, 'Fine.');
  assert.deepEqual(created, ['s1', 's2']);
});

test('a closed native session is retried once on a fresh one', async () => {
  const { engine, created } = fakeEngine(async (id, _t, n, emit) => {
    if (n === 1) throw Object.assign(new Error('closed'), { code: ERR_SESSION });
    queueMicrotask(() => (emit.token(id, 'Back.'), emit.complete(id)));
  });
  const r = await session(engine).send('hello there', cb());
  assert.equal(r.text, 'Back.');
  assert.equal(r.error, null);
  assert.equal(created.length, 2);
});

test('Stop (signal) ends the turn, and late events from it are ignored', async () => {
  let lateId = '';
  const { engine } = fakeEngine(async (id, _t, n, emit) => {
    if (n === 1) {
      lateId = id;
      emit.token(id, 'Partial ');
      return;
    }
    queueMicrotask(() => (emit.token(id, 'Second answer.'), emit.complete(id)));
  });
  const s = session(engine);
  const ac = new AbortController();
  const p = s.send('first', cb({ signal: ac.signal }));
  await new Promise((r) => setTimeout(r, 5));
  ac.abort();
  const r = await p;
  assert.equal(r.cancelled, true);
  const texts = [];
  const second = s.send('second', cb({ onText: (t) => texts.push(t) }));
  engine.emit.token(lateId, 'LATE');
  engine.emit.complete(lateId);
  const r2 = await second;
  assert.equal(r2.text, 'Second answer.');
  assert.ok(texts.every((t) => !t.includes('LATE')));
});

test('Stop during the command rewrite returns at once', async () => {
  const { engine } = fakeEngine(async () => {});
  const ac = new AbortController();
  const started = Date.now();
  const p = rewriteAsCommand(engine, 'I will be taking iron from monday', '2026-12-17', 20000, ac.signal);
  setTimeout(() => ac.abort(), 10);
  assert.equal(await p, '');
  assert.ok(Date.now() - started < 2000);
});

test('keywords match on word edges, not inside words', () => {
  assert.equal(questionTopics('what is the reason').child, false);
  assert.equal(questionTopics('ask that person').child, false);
  assert.equal(questionTopics('kidney stone').child, false);
  assert.equal(questionTopics('tell me again').trends, false);
  assert.equal(questionTopics('can I eat chocolate').trends, false);
  assert.equal(questionTopics('how is my son').child, true);
  assert.equal(questionTopics('my kids vaccines').child, true);
  assert.equal(questionTopics('weight gained this month').trends, true);
  assert.equal(questionTopics('pregnancy week').pregnancy, true);
  assert.equal(questionTopics('मेरे बच्चे का टीका').child, true);
  assert.equal(questionTopics('लस्सी पी सकती हूँ').child, false);
});

test('a short reply to Alphi is a follow-up, not a topic picker', () => {
  const s = toHealthSnapshot({
    user: { activeJourney: 'pregnancy' },
    pregnancies: [{ id: 'p1', isActive: true, lmpDate: '2026-09-29' }],
    medicines: [{ id: 'm1', medicineName: 'Iron', status: 'active' }],
    appointments: [{ id: 'a1', appointmentDate: '2026-12-26', status: 'scheduled' }],
  });
  assert.ok(clarifyQuestion('yes', s, 'en', '2026-12-17'), 'starting a chat with "yes" offers topics');
  assert.equal(clarifyQuestion('yes', s, 'en', '2026-12-17', undefined, true), null);
  assert.equal(clarifyQuestion('why?', s, 'en', '2026-12-17', undefined, true), null);
  assert.equal(clarifyQuestion('नहीं', s, 'en', '2026-12-17', undefined, true), null);
});
