import { test } from 'node:test';
import assert from 'node:assert/strict';

const { calculatePregnancyProgress, trimesterForWeek } = await import('../../shared/src/pregnancyEngine.ts');
const { getWeeklyDevelopment, getWeeklyTimeline } = await import('../../shared/src/content/weeklyDevelopmentI18n.ts');

test('trimester: weeks 1-13 first, 14-27 second, 28 on third (matches the weekly guide)', () => {
  assert.equal(trimesterForWeek(12), 1);
  assert.equal(trimesterForWeek(13), 1);
  assert.equal(trimesterForWeek(14), 2);
  assert.equal(trimesterForWeek(27), 2);
  assert.equal(trimesterForWeek(28), 3);
  // LMP 84 days ago = Week 13, Day 0: still the first trimester, as the milestone says
  const p = calculatePregnancyProgress('2026-01-01', undefined, undefined, '2026-03-26');
  assert.equal(p.gestationalWeek, 13);
  assert.equal(p.trimester, 1);
  assert.match(p.weeklyInfo.milestone, /End of 1st Trimester/);
});

test('weekly guide: translated text, same weeks and trimesters as the engine', () => {
  const p = calculatePregnancyProgress('2026-01-01', undefined, undefined, '2026-03-26');
  const hi = getWeeklyTimeline('hi');
  assert.deepEqual(
    hi.map((w) => [w.week, w.trimester]),
    p.weeklyTimeline.map((w) => [w.week, w.trimester])
  );
  assert.notEqual(getWeeklyDevelopment(13, 'hi').babySizeComparison, 'Lime');
  assert.equal(getWeeklyDevelopment(13, 'en').babySizeComparison, 'Lime');
  assert.equal(getWeeklyDevelopment(13, 'mr').week, 13);
});
