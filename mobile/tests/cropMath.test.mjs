import { test } from 'node:test';
import assert from 'node:assert/strict';

const {
  clampOffset,
  computeCropRect,
  rotatedDimensions,
} = await import('../src/components/AvatarMedia/cropMath.ts');

test('cropMath: rotatedDimensions swaps width and height on 90 and 270 deg', () => {
  assert.deepEqual(rotatedDimensions(1200, 800, 0), { width: 1200, height: 800 });
  assert.deepEqual(rotatedDimensions(1200, 800, 90), { width: 800, height: 1200 });
  assert.deepEqual(rotatedDimensions(1200, 800, 180), { width: 1200, height: 800 });
  assert.deepEqual(rotatedDimensions(1200, 800, 270), { width: 800, height: 1200 });
});

test('cropMath: clampOffset keeps landscape and portrait photos covering the crop square', () => {
  // 1200x800 inside 300x300 at scale 1 -> displayed 450x300 -> maxTx = 75, maxTy = 0
  assert.deepEqual(clampOffset(200, 50, 1200, 800, 300, 1), { tx: 75, ty: 0 });
  assert.deepEqual(clampOffset(-200, -50, 1200, 800, 300, 1), { tx: -75, ty: 0 });
  // Portrait 800x1200 at scale 1 -> displayed 300x450 -> maxTx = 0, maxTy = 75
  assert.deepEqual(clampOffset(40, -180, 800, 1200, 300, 1), { tx: 0, ty: -75 });
});

test('cropMath: computeCropRect matches center, edge pan, and 2x zoom accurately', () => {
  // Center crop of 1200x800 at 1x -> [200, 0, 800]
  assert.deepEqual(
    computeCropRect({ imgW: 1200, imgH: 800, frameSize: 300, scale: 1, tx: 0, ty: 0 }),
    { originX: 200, originY: 0, size: 800 }
  );
  // Pan image right (+75) -> crops left square [0, 0, 800]
  assert.deepEqual(
    computeCropRect({ imgW: 1200, imgH: 800, frameSize: 300, scale: 1, tx: 75, ty: 0 }),
    { originX: 0, originY: 0, size: 800 }
  );
  // 2x zoom centered -> [400, 200, 400]
  assert.deepEqual(
    computeCropRect({ imgW: 1200, imgH: 800, frameSize: 300, scale: 2, tx: 0, ty: 0 }),
    { originX: 400, originY: 200, size: 400 }
  );
});
