import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attentionQueue } from '../src/utils/attentionQueue.ts';

const TODAY = '2026-12-24';
const dose = (id, date, time) => ({ id, scheduledDate: date, scheduledTime: time });

test("Needs attention: earlier days' missed doses fold into one card, today's doses still show", () => {
  const missed = [dose('m1', TODAY, '08:00'), ...Array.from({ length: 30 }, (_, i) => dose(`old${i}`, '2026-12-1' + (i % 9), '09:00'))];
  const pending = [dose('p1', TODAY, '09:00'), dose('p2', TODAY, '21:00')];
  const vaccines = [{ id: 'v1', status: 'due' }];
  const items = attentionQueue(pending, missed, vaccines, '10:00', TODAY);
  assert.deepEqual(
    items.map((i) => i.kind),
    ['missed', 'pending', 'vaccine', 'olderMissed']
  );
  assert.equal(items[0].dose.id, 'm1');
  assert.equal(items[1].dose.id, 'p1');
  assert.equal(items[3].count, 30);
});

test('Needs attention: only old missed doses still shows a card', () => {
  const items = attentionQueue([], [dose('old', '2026-12-20', '09:00')], [], '10:00', TODAY);
  assert.deepEqual(items, [{ kind: 'olderMissed', count: 1 }]);
});
