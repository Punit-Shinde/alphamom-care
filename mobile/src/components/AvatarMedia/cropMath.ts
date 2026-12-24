export type RotationDeg = 0 | 90 | 180 | 270;

export function clamp(val: number, min: number, max: number): number {
  const clamped = Math.min(max, Math.max(min, val));
  return clamped === 0 ? 0 : clamped;
}

/** Natural pixel dimensions after applying a 0/90/180/270 degree rotation. */
export function rotatedDimensions(width: number, height: number, rotation: RotationDeg): { width: number; height: number } {
  if (rotation === 90 || rotation === 270) {
    return { width: height, height: width };
  }
  return { width, height };
}

/**
 * Displayed image dimensions inside a square `frameSize` crop viewport at `scale >= 1`,
 * where `scale = 1` fits the shorter side flush ("cover") to the viewport.
 */
export function displayedSize(imgW: number, imgH: number, frameSize: number, scale: number) {
  const safeW = Math.max(1, imgW);
  const safeH = Math.max(1, imgH);
  const baseScale = frameSize / Math.min(safeW, safeH);
  const totalScale = baseScale * Math.max(1, scale);
  return {
    baseScale,
    totalScale,
    dispW: safeW * totalScale,
    dispH: safeH * totalScale,
  };
}

/** Clamps pan `(tx, ty)` so the image always covers the entire crop square without gaps. */
export function clampOffset(
  tx: number,
  ty: number,
  imgW: number,
  imgH: number,
  frameSize: number,
  scale: number
): { tx: number; ty: number } {
  const { dispW, dispH } = displayedSize(imgW, imgH, frameSize, scale);
  const maxTx = Math.max(0, (dispW - frameSize) / 2);
  const maxTy = Math.max(0, (dispH - frameSize) / 2);
  return {
    tx: clamp(tx, -maxTx, maxTx),
    ty: clamp(ty, -maxTy, maxTy),
  };
}

/**
 * Computes the exact square crop rectangle `{ originX, originY, size }` in rotated natural image
 * pixels matching the preview transform `(tx, ty, scale)` inside `frameSize`.
 */
export function computeCropRect({
  imgW,
  imgH,
  frameSize,
  scale,
  tx,
  ty,
}: {
  imgW: number;
  imgH: number;
  frameSize: number;
  scale: number;
  tx: number;
  ty: number;
}): { originX: number; originY: number; size: number } {
  const safeW = Math.max(1, imgW);
  const safeH = Math.max(1, imgH);
  const clamped = clampOffset(tx, ty, safeW, safeH, frameSize, scale);
  const { totalScale, dispW, dispH } = displayedSize(safeW, safeH, frameSize, scale);
  const imgLeft = (frameSize - dispW) / 2 + clamped.tx;
  const imgTop = (frameSize - dispH) / 2 + clamped.ty;

  const rawX = Math.max(0, Math.round(-imgLeft / totalScale));
  const rawY = Math.max(0, Math.round(-imgTop / totalScale));
  const rawSize = Math.max(1, Math.round(frameSize / totalScale));

  const size = Math.min(rawSize, safeW - rawX, safeH - rawY);
  const originX = clamp(rawX, 0, Math.max(0, safeW - size));
  const originY = clamp(rawY, 0, Math.max(0, safeH - size));
  return { originX, originY, size: Math.max(1, size) };
}
