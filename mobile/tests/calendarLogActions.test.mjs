import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calendarLogActions } from '../src/components/HomeCareCalendar/utils.ts';
import { getVisibleCalendarLegend } from '../../shared/src/phaseProfile.ts';

const period = getVisibleCalendarLegend({ middleView: 'periods', hasChildren: true });
const pregnancy = getVisibleCalendarLegend({ middleView: 'pregnancy', hasChildren: false });
const actions = (filters, visible = period, future = false) =>
  Object.entries(calendarLogActions(visible, filters, future)).filter(([, show]) => show).map(([key]) => key);

test('All shows enabled date actions without sleep and water', () => {
  assert.deepEqual(actions([]), ['period', 'appointment']);
  assert.deepEqual(actions([], pregnancy), ['appointment']);
  assert.deepEqual(actions([], pregnancy, true), ['appointment']);
});

test('calendar selections limit the menu to relevant forms', () => {
  assert.deepEqual(actions(['appointment']), ['appointment']);
  assert.deepEqual(actions(['dailyLog']), ['dailyLog']);
  assert.deepEqual(actions(['dailyLog'], period, true), []);
  assert.deepEqual(actions(['fertile', 'ovulation']), ['period']);
  assert.deepEqual(actions(['period', 'appointment'], pregnancy), ['appointment']);
  assert.deepEqual(actions(['period', 'dailyLog', 'medicine']), ['period']);
  assert.deepEqual(actions(['medicine', 'vaccination', 'milestone']), []);
});
