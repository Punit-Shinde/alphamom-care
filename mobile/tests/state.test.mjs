import test from 'node:test';
import assert from 'node:assert/strict';
import { resource, sessionResource, resetSession } from '../src/stores/resource.ts';
import { createFields } from '../src/stores/useFields.ts';
import { trackRequest } from '../src/stores/operations.ts';
import { setTabSessionValue, getTabSessionValue } from '../src/preferences/tabSessionState.ts';

test('first load, empty, refresh and successful retry', async () => {
  const store = resource(items => items.length === 0);
  const states = [store.getState().status];
  store.subscribe(s => states.push(s.status));
  await store.run(async () => []);
  await store.run(async () => { throw Error('offline'); });
  assert.deepEqual(store.getState().data, []);
  assert.equal(store.getState().error, 'offline');
  await store.run(async () => ['record']);
  assert.deepEqual(states, ['idle', 'loading', 'empty', 'refreshing', 'error', 'refreshing', 'success']);
  assert.equal(store.getState().error, null);
});

test('a failed initial load never masquerades as an empty list', async () => {
  const store = resource(rows => !rows.length);
  await store.run(async () => { throw Error('read failed'); });
  assert.equal(store.getState().status, 'error');
  assert.equal(store.getState().data, null);
});

test('later child selection wins even when the first request finishes last', async () => {
  const store = resource();
  const slow = Promise.withResolvers();
  const first = store.run(() => slow.promise);
  await store.run(async () => 'second');
  slow.resolve('first');
  assert.equal(await first, false);
  assert.equal(store.getState().data, 'second');
});

test('exclusive operations ignore a second tap and discard cancelled output', async () => {
  const action = resource();
  const pending = Promise.withResolvers();
  const first = action.run(() => pending.promise, true);
  let duplicate = false;
  assert.equal(await action.run(async () => { duplicate = true; }, true), false);
  action.cancel();
  pending.resolve('photo');
  assert.equal(await first, false);
  assert.equal(duplicate, false);
  assert.equal(action.getState().data, null);
  assert.equal(action.getState().status, 'cancelled');
});

test('partial results retain successful sections', async () => {
  const store = resource(undefined, row => !row.secondary);
  await store.run(async () => ({ main: 1, secondary: null }));
  assert.equal(store.getState().status, 'partial');
  assert.equal(store.getState().data.main, 1);
});

test('session reset invalidates pending reads and clears records and selected child', async () => {
  const store = sessionResource();
  await store.run(async () => 'old');
  setTabSessionValue('child:selectedId', 'old');
  const pending = Promise.withResolvers();
  const read = store.run(() => pending.promise);
  const request = trackRequest('GET', '/notes', () => pending.promise);
  resetSession();
  pending.resolve('old');
  await assert.rejects(request, /Session changed/);
  assert.equal(await read, false);
  assert.equal(store.getState().status, 'idle');
  assert.equal(store.getState().data, null);
  assert.equal(getTabSessionValue('child:selectedId'), undefined);
});

test('independent drafts preserve functional updates and skip unchanged values', () => {
  const first = createFields({ count: 0, title: '' });
  const second = createFields({ count: 0, title: '' });
  let changes = 0;
  first.store.subscribe(() => changes++);
  first.setters.count(n => n + 1);
  first.setters.count(n => n + 1);
  first.setters.title('');
  assert.equal(changes, 2);
  assert.equal(first.store.getState().count, 2);
  assert.equal(second.store.getState().count, 0);
});
