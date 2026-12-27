import test from 'node:test';
import assert from 'node:assert/strict';
import { accountPages } from '../src/screens/SettingsScreen/accountPages.ts';

test('Account closes at the root and groups only preferences, phase and notifications under Settings', () => {
  const children = (parent) => Object.keys(accountPages).filter(key => accountPages[key].parent === parent);
  assert.deepEqual(children(null), ['account']);
  assert.deepEqual(children('account'), ['settings', 'privacy', 'advanced', 'about', 'help']);
  assert.deepEqual(children('settings'), ['prefs', 'phase', 'notifications']);
});
