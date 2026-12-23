import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  TAB_FREQUENCIES,
  courseLengthOf,
  dailyCountOf,
  dailyFrequencyFor,
  defaultTimesFor,
  endDateFor,
  nameSuggestions,
  startChoiceOf,
  tabOfFrequency,
} from '../src/screens/MedicineScreen/formPresets.ts';
import { FREQUENCY_OPTIONS, MEDICINE_FORMS } from '../src/screens/MedicineScreen/utils.ts';
import { APP_ICONS, medicineFormIcon, timeOfDayIcon } from '../src/utils/appIcons.ts';

test('the four schedule tabs cover every saved schedule exactly once', () => {
  const all = Object.values(TAB_FREQUENCIES).flat();
  assert.equal(new Set(all).size, all.length);
  assert.deepEqual([...all].sort(), FREQUENCY_OPTIONS.map((f) => f.key).sort());
  assert.equal(tabOfFrequency('two_times_a_week'), 'week');
  assert.equal(tabOfFrequency('every_21_days'), 'every');
});

test('daily 1x to 4x pick the frequency and the usual times', () => {
  assert.equal(dailyFrequencyFor(2), 'twice_daily');
  assert.equal(dailyFrequencyFor(4), 'custom_times_per_day');
  assert.deepEqual(defaultTimesFor(2), ['09:00', '21:00']);
  assert.equal(defaultTimesFor(3).length, 3);
  assert.equal(dailyCountOf('custom_times_per_day', ['08:00', '12:00', '16:00', '20:00', '22:00']), 4);
  assert.equal(dailyCountOf('alternate_days', ['09:00']), null);
});

test('start and course length chips match the dates', () => {
  assert.equal(startChoiceOf('2026-12-23', '2026-12-23'), 'today');
  assert.equal(startChoiceOf('2026-12-24', '2026-12-23'), 'tomorrow');
  assert.equal(startChoiceOf('2026-12-30', '2026-12-23'), 'pick');
  assert.equal(endDateFor('2026-12-23', 7), '2026-12-29');
  assert.equal(courseLengthOf('2026-12-23', '2026-12-29'), 7);
  assert.equal(courseLengthOf('2026-12-23', '2026-12-31'), null);
});

test('name suggestions put her own medicines for that person first, without repeats', () => {
  const meds = [
    { medicineName: 'Calpol', forMemberType: 'child', forMemberId: 'c1', updatedAt: '2026-12-20' },
    { medicineName: 'Dydrogesterone', forMemberType: 'self', updatedAt: '2026-12-21' },
    { medicineName: 'iron', forMemberType: 'self', updatedAt: '2026-12-10' },
  ];
  const self = nameSuggestions(meds, 'self');
  assert.equal(self[0], 'Dydrogesterone');
  assert.equal(self.filter((n) => n.toLowerCase() === 'iron').length, 1);
  assert.ok(!self.includes('Calpol'));
  assert.equal(nameSuggestions(meds, 'child', 'c1')[0], 'Calpol');
  assert.ok(self.length <= 6);
});

test('every icon in the app list exists in the icon font, and every medicine form has one', () => {
  const glyphs = JSON.parse(
    readFileSync(
      new URL('../node_modules/@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json', import.meta.url),
      'utf8'
    )
  );
  for (const [key, spec] of Object.entries(APP_ICONS)) assert.ok(spec.name in glyphs, `${key}: ${spec.name}`);
  for (const f of MEDICINE_FORMS) assert.equal(medicineFormIcon(f), `med_${f}`);
  assert.equal(timeOfDayIcon('08:00'), 'time_morning');
  assert.equal(timeOfDayIcon('21:00'), 'time_night');
});
