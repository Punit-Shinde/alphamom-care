import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createModelManager } from '../src/ai/model/modelManager.ts';
import { MODELS } from '../src/ai/model/catalog.ts';

const RAM = 64 * 1024 ** 3;
const tick = () => new Promise((r) => setTimeout(r, 0));
const deferred = () => {
  let resolve;
  const promise = new Promise((r) => (resolve = r));
  return { promise, resolve };
};

/** A phone whose downloads finish at once and whose engine can be held mid-call. */
function fakePhone() {
  const files = new Map();
  const kv = new Map();
  const calls = [];
  const engine = {
    ready: false,
    loaded: null,
    hash: null,
    initGate: null,
    releaseGate: null,
    initFails: 0,
    async sha256File(path) {
      calls.push(['hash', path]);
      if (engine.hash) return engine.hash(path);
      return MODELS.find((m) => path.endsWith(`${m.file}.part`)).sha256;
    },
    isEngineReady: () => engine.ready,
    async initializeEngine(o) {
      calls.push(['init', o.modelPath, o.preferGpu]);
      if (engine.initGate) await engine.initGate;
      if (engine.initFails > 0) {
        engine.initFails--;
        throw new Error('OpenCL driver failed');
      }
      engine.ready = true;
      engine.loaded = o.modelPath;
      return { backend: o.preferGpu ? 'gpu' : 'cpu' };
    },
    async releaseEngine() {
      calls.push(['release']);
      if (engine.releaseGate) await engine.releaseGate;
      engine.ready = false;
      engine.loaded = null;
    },
  };
  const fs = {
    documentDirectory: 'file:///doc/',
    async getInfoAsync(uri) {
      return files.has(uri) ? { exists: true, size: files.get(uri) } : { exists: false };
    },
    async getFreeDiskStorageAsync() {
      return 1e12;
    },
    async makeDirectoryAsync() {},
    async deleteAsync(uri) {
      calls.push(['delete', uri]);
      files.delete(uri);
    },
    async moveAsync({ from, to }) {
      if (fs.moveFails) throw new Error('disk full');
      files.set(to, files.get(from));
      files.delete(from);
    },
    createDownloadResumable(url, uri) {
      const total = MODELS.find((m) => url.endsWith(m.file)).sizeBytes;
      const run = async () => {
        files.set(uri, total);
        return { status: 200, uri };
      };
      return { downloadAsync: run, resumeAsync: run, pauseAsync: async () => ({}), cancelAsync: async () => {} };
    },
  };
  const store = { getItem: async (k) => kv.get(k) ?? null, setItem: async (k, v) => void kv.set(k, v), removeItem: async (k) => void kv.delete(k) };
  const mgr = createModelManager({ fs, kv: store, engine, totalMemory: RAM, onChange: () => {}, resumeFromBytes: true });
  return { fs, engine, kv, files, calls, mgr };
}

const full = MODELS.find((m) => m.id === 'gemma-4-e2b');
const lite = MODELS.find((m) => m.id === 'qwen3-0.6b');

test('removing the model invalidates chat sessions even when nothing is loaded', async () => {
  const { mgr } = fakePhone();
  await mgr.init();
  await mgr.startDownload(full.id);
  assert.equal(await mgr.ensureEngine(), true);
  const gen = mgr.getGeneration();
  await mgr.removeModel();
  assert.ok(mgr.getGeneration() > gen, 'a session made on the Full model must be rebuilt');
  assert.equal(mgr.getState().status, 'not_installed');
});

test('a question during a release waits for it and loads again, instead of using the closing engine', async () => {
  const { mgr, engine, calls } = fakePhone();
  await mgr.init();
  await mgr.startDownload(lite.id);
  assert.equal(await mgr.ensureEngine(), true);
  const gate = deferred();
  engine.releaseGate = gate.promise;
  const releasing = mgr.releaseEngine();
  await tick();
  // The native engine still says ready while it is being freed
  assert.equal(engine.isEngineReady(), true);
  const loaded = mgr.ensureEngine();
  gate.resolve();
  await releasing;
  assert.equal(await loaded, true);
  assert.equal(engine.ready, true);
  assert.deepEqual(calls.filter((c) => c[0] !== 'delete' && c[0] !== 'hash').map((c) => c[0]), ['init', 'release', 'init']);
  assert.equal(mgr.getState().status, 'ready');
});

test('removing the model during a load waits for it, then frees the engine', async () => {
  const { mgr, engine } = fakePhone();
  await mgr.init();
  await mgr.startDownload(full.id);
  const gate = deferred();
  engine.initGate = gate.promise;
  const loading = mgr.ensureEngine();
  await tick();
  const removing = mgr.removeModel();
  gate.resolve();
  assert.equal(await loading, false);
  await removing;
  assert.equal(engine.ready, false, 'the engine must not keep the deleted file open');
  assert.equal(mgr.getState().status, 'not_installed');
  assert.equal(mgr.getState().model, null);
});

test('a slow check of a removed download never touches the next download', async () => {
  const { mgr, engine, files } = fakePhone();
  await mgr.init();
  const hashGate = deferred();
  let first = true;
  engine.hash = async () => {
    if (first) {
      first = false;
      await hashGate.promise;
      return 'wrong';
    }
    return lite.sha256;
  };
  const firstDownload = mgr.startDownload(full.id);
  await tick();
  assert.equal(mgr.getState().status, 'verifying');
  await mgr.cancelDownload();
  await mgr.startDownload(lite.id);
  assert.equal(mgr.getState().status, 'installed');
  hashGate.resolve();
  await firstDownload;
  assert.equal(mgr.getState().status, 'installed');
  assert.equal(mgr.getState().model.id, lite.id);
  assert.ok(files.has(`file:///doc/models/${lite.file}`));
});

test('a failed rename after the check ends in an error, not stuck on verifying', async () => {
  const { mgr, fs } = fakePhone();
  await mgr.init();
  fs.moveFails = true;
  await mgr.startDownload(lite.id);
  assert.equal(mgr.getState().status, 'not_installed');
  assert.equal(mgr.getState().error, 'downloadFailed');
});

test('a GPU load failure retries on the CPU and later loads go straight to the CPU', async () => {
  const { mgr, engine, calls, kv } = fakePhone();
  await mgr.init();
  await mgr.startDownload(lite.id);
  engine.initFails = 1;
  assert.equal(await mgr.ensureEngine(), true);
  assert.equal(mgr.getState().backend, 'cpu');
  assert.deepEqual(calls.filter((c) => c[0] === 'init').map((c) => c[2]), [true, false]);
  assert.equal(kv.get('alphamom_ai_cpu_only_v1'), '1');

  // A new app start remembers it
  const again = fakePhone();
  again.kv.set('alphamom_ai_cpu_only_v1', '1');
  await again.mgr.init();
  await again.mgr.startDownload(lite.id);
  assert.equal(await again.mgr.ensureEngine(), true);
  assert.deepEqual(again.calls.filter((c) => c[0] === 'init').map((c) => c[2]), [false]);
});

test('an answer that fails in the GPU driver switches to the CPU for the next load', async () => {
  const { mgr, engine, calls } = fakePhone();
  await mgr.init();
  await mgr.startDownload(lite.id);
  assert.equal(await mgr.ensureEngine(), true);
  assert.equal(mgr.getState().backend, 'gpu');
  // Ordinary errors and cancels change nothing
  mgr.noteGenerationError('Max number of tokens reached');
  mgr.noteGenerationError('OpenCL error', true);
  await tick();
  assert.equal(engine.ready, true);
  mgr.noteGenerationError('Failed to invoke the OpenCL kernel');
  await tick();
  await tick();
  assert.equal(engine.ready, false);
  assert.equal(await mgr.ensureEngine(), true);
  assert.deepEqual(calls.filter((c) => c[0] === 'init').map((c) => c[2]), [true, false]);
});
