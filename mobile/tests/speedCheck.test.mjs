import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSlowReply } from '../src/ai/model/speedRule.ts';

test('a Full model on the CPU, or under about 3 words a second, counts as slow', () => {
  assert.equal(isSlowReply(400, 5000, 'cpu'), true);
  assert.equal(isSlowReply(400, 60000, 'gpu'), true);
  assert.equal(isSlowReply(400, 5000, 'gpu'), false);
  assert.equal(isSlowReply(30, 60000, 'gpu'), false); // too short to judge
});
