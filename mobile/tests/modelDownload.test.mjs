import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createModelManager } from '../src/ai/model/modelManager.ts';
import { MODELS, modelUrl } from '../src/ai/model/catalog.ts';

/** A phone whose download is cut off once, like Android dropping the socket in the background. */
function fakePhone({ cutAt, ignoreRange = false }) {
  const files = new Map();
  const kv = new Map();
  let cuts = 0;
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
      files.delete(uri);
    },
    async moveAsync({ from, to }) {
      files.set(to, files.get(from));
      files.delete(from);
    },
    createDownloadResumable(url, uri, _o, onProgress, resumeData) {
      const total = MODELS.find((m) => url.endsWith(m.file)).sizeBytes;
      const run = async () => {
        const start = resumeData && !ignoreRange ? Number(resumeData) : 0;
        const base = resumeData && ignoreRange ? files.get(uri) ?? 0 : start;
        if (cuts === 0 && cutAt) {
          cuts++;
          files.set(uri, cutAt);
          onProgress({ totalBytesWritten: cutAt, totalBytesExpectedToWrite: total });
          throw new Error('Software caused connection abort');
        }
        files.set(uri, ignoreRange ? base + total : total);
        return { status: start ? (ignoreRange ? 200 : 206) : 200, uri };
      };
      return { downloadAsync: run, resumeAsync: run, pauseAsync: async () => ({}), cancelAsync: async () => {} };
    },
  };
  const engine = {
    async sha256File() {
      return MODELS[0].sha256;
    },
    isEngineReady: () => false,
    async initializeEngine() {
      return { backend: 'cpu' };
    },
    async releaseEngine() {},
  };
  const store = { getItem: async (k) => kv.get(k) ?? null, setItem: async (k, v) => void kv.set(k, v), removeItem: async (k) => void kv.delete(k) };
  return { fs, engine, kv: store, files };
}

test('a download cut off in the background continues and installs', async () => {
  const m = MODELS[0];
  const phone = fakePhone({ cutAt: Math.floor(m.sizeBytes / 3) });
  const mgr = createModelManager({ fs: phone.fs, kv: phone.kv, engine: phone.engine, totalMemory: 64 * 1024 ** 3, onChange: () => {}, resumeFromBytes: true });
  await mgr.init();
  await mgr.startDownload(m.id);
  assert.equal(mgr.getState().status, 'paused');
  assert.equal(mgr.getState().error, 'interrupted');
  await mgr.onAppActive();
  assert.equal(mgr.getState().status, 'installed');
  assert.equal(mgr.getState().error, null);
});

test('a part file left by a closed app is offered as paused, not damaged', async () => {
  const m = MODELS[0];
  const phone = fakePhone({ cutAt: 0 });
  phone.files.set(`file:///doc/models/${m.file}.part`, 1000);
  await phone.kv.setItem('alphamom_ai_model_v1', JSON.stringify({ modelId: m.id, installed: false }));
  const mgr = createModelManager({ fs: phone.fs, kv: phone.kv, engine: phone.engine, totalMemory: 64 * 1024 ** 3, onChange: () => {}, resumeFromBytes: true });
  await mgr.init();
  assert.equal(mgr.getState().status, 'paused');
  await mgr.resumeDownload();
  assert.equal(mgr.getState().status, 'installed');
});

test('a model file replaced upstream (smaller) stops with an error instead of looping at 96%', async () => {
  const gemma = MODELS.find((m) => m.id === 'gemma-4-e2b');
  // Downloads are pinned to the upload whose size and checksum the app knows
  assert.match(modelUrl(gemma), /resolve\/0cf3bf1bda4b23e529296ca85ea8ba97807e027c\//);

  const served = 2481831936; // what "main" served after the 2026-12-14 upload
  const phone = fakePhone({ cutAt: 0 });
  let downloads = 0;
  phone.fs.createDownloadResumable = (url, uri, _o, onProgress) => {
    const run = async () => {
      downloads++;
      phone.files.set(uri, served);
      onProgress({ totalBytesWritten: served, totalBytesExpectedToWrite: served });
      return { status: 200, uri };
    };
    return { downloadAsync: run, resumeAsync: run, pauseAsync: async () => ({}), cancelAsync: async () => {} };
  };
  const mgr = createModelManager({ fs: phone.fs, kv: phone.kv, engine: phone.engine, totalMemory: 64 * 1024 ** 3, onChange: () => {}, resumeFromBytes: true });
  await mgr.init();
  await mgr.startDownload(gemma.id);
  await mgr.onAppActive();
  assert.equal(mgr.getState().status, 'not_installed');
  assert.equal(mgr.getState().error, 'checksumFailed');
  assert.equal(downloads, 1);
});

test('the model is unloaded on request and loads again for the next question', async () => {
  const m = MODELS[0];
  const phone = fakePhone({ cutAt: 0 });
  let ready = false;
  let releases = 0;
  phone.engine.isEngineReady = () => ready;
  phone.engine.initializeEngine = async () => {
    ready = true;
    return { backend: 'gpu' };
  };
  phone.engine.releaseEngine = async () => {
    ready = false;
    releases++;
  };
  const mgr = createModelManager({ fs: phone.fs, kv: phone.kv, engine: phone.engine, totalMemory: 64 * 1024 ** 3, onChange: () => {}, resumeFromBytes: true });
  await mgr.init();
  await mgr.startDownload(m.id);
  assert.equal(await mgr.ensureEngine(), true);
  assert.equal(mgr.getState().status, 'ready');
  const gen = mgr.getGeneration();
  await mgr.releaseEngine();
  assert.equal(releases, 1);
  assert.equal(mgr.getState().status, 'installed');
  assert.equal(mgr.getGeneration(), gen + 1);
  // Nothing loaded: a second release does nothing
  await mgr.releaseEngine();
  assert.equal(releases, 1);
  assert.equal(await mgr.ensureEngine(), true);
  assert.equal(mgr.getState().status, 'ready');
});
