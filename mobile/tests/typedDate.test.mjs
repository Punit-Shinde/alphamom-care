import test from 'node:test';
import assert from 'node:assert/strict';
import { maskTypedDate, parseTypedDate } from '../src/components/DateTimePickers/helpers.ts';

test('typed dates are masked in her format', () => {
  assert.equal(maskTypedDate('2112', 'DD-MM-YYYY'), '21-12');
  assert.equal(maskTypedDate('21/12/2026', 'DD-MM-YYYY'), '21-12-2026');
  assert.equal(maskTypedDate('20261221', 'YYYY-MM-DD'), '2026-12-21');
});

test('typed dates parse to ISO, and impossible dates are refused', () => {
  assert.equal(parseTypedDate('21-12-2026', 'DD-MM-YYYY'), '2026-12-21');
  assert.equal(parseTypedDate('12-21-2026', 'MM-DD-YYYY'), '2026-12-21');
  assert.equal(parseTypedDate('2026-12-21', 'YYYY-MM-DD'), '2026-12-21');
  assert.equal(parseTypedDate('31-02-2026', 'DD-MM-YYYY'), null);
  assert.equal(parseTypedDate('29-02-2028', 'DD-MM-YYYY'), '2028-02-29');
  assert.equal(parseTypedDate('21-12-26', 'DD-MM-YYYY'), null);
});
