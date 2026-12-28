import test from 'node:test';
import assert from 'node:assert/strict';
import { accountPages, settingsSections } from '../src/screens/SettingsScreen/accountPages.ts';

test('Account goes at most one page deep; Settings opens its cards in place', () => {
  const children = (parent) => Object.keys(accountPages).filter(key => accountPages[key].parent === parent);
  assert.deepEqual(children(null), ['account']);
  assert.deepEqual(children('account'), ['settings', 'privacy', 'advanced', 'about', 'help']);
  // No third level: nothing has a sub page as its parent
  for (const key of children('account')) assert.deepEqual(children(key), []);
  assert.deepEqual(Object.keys(settingsSections), ['prefs', 'phase', 'notifications']);
});
