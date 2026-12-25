import { Image, Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import { computeCropRect, rotatedDimensions, type RotationDeg } from './cropMath';

export interface PickedPhotoResult {
  /** Cropped 320x320 JPEG data URL (or file URI) saved immediately on selection. */
  uri: string;
  /** Full-frame source image URI (downscaled to max 1080px) so the user can pan/zoom/rotate in Adjust. */
  sourceUri: string;
}

const AVATAR_OUTPUT_SIZE = 320;
const SOURCE_MAX_DIM = 1080;

/** Reads natural `{ width, height }` for any local/data image URI. */
export async function getImageDimensions(uri: string): Promise<{ width: number; height: number }> {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    return new Promise((resolve, reject) => {
      const img = new window.Image();
      img.onload = () => resolve({ width: img.naturalWidth || img.width, height: img.naturalHeight || img.height });
      img.onerror = () => reject(new Error('Failed to load image dimensions'));
      img.src = uri;
    });
  }
  return new Promise((resolve, reject) => {
    Image.getSize(
      uri,
      (width, height) => resolve({ width, height }),
      (err) => reject(err || new Error('Failed to load image size'))
    );
  });
}

/**
 * Produces a 320x320 JPEG data URL from `sourceUri` using the exact WhatsApp-style
 * pan `(tx, ty)`, zoom `scale`, and `rotation` chosen in PhotoAdjustModal.
 */
export async function cropAndExportAvatar({
  sourceUri,
  rotation,
  frameSize,
  scale,
  tx,
  ty,
}: {
  sourceUri: string;
  rotation: RotationDeg;
  frameSize: number;
  scale: number;
  tx: number;
  ty: number;
}): Promise<string> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load image'));
      el.src = sourceUri;
    });
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    const rot = rotatedDimensions(natW, natH, rotation);

    // Render rotated full image onto an offscreen canvas first so crop coords are exact
    const rotCanvas = document.createElement('canvas');
    rotCanvas.width = rot.width;
    rotCanvas.height = rot.height;
    const rCtx = rotCanvas.getContext('2d');
    if (!rCtx) throw new Error('Canvas unavailable');

    rCtx.save();
    rCtx.translate(rot.width / 2, rot.height / 2);
    rCtx.rotate((rotation * Math.PI) / 180);
    rCtx.drawImage(img, -natW / 2, -natH / 2, natW, natH);
    rCtx.restore();

    const crop = computeCropRect({
      imgW: rot.width,
      imgH: rot.height,
      frameSize,
      scale,
      tx,
      ty,
    });

    const outCanvas = document.createElement('canvas');
    outCanvas.width = AVATAR_OUTPUT_SIZE;
    outCanvas.height = AVATAR_OUTPUT_SIZE;
    const oCtx = outCanvas.getContext('2d');
    if (!oCtx) throw new Error('Canvas unavailable');
    oCtx.drawImage(
      rotCanvas,
      crop.originX,
      crop.originY,
      crop.size,
      crop.size,
      0,
      0,
      AVATAR_OUTPUT_SIZE,
      AVATAR_OUTPUT_SIZE
    );
    return outCanvas.toDataURL('image/jpeg', 0.88);
  }

  // Native iOS/Android via expo-image-manipulator
  let workingUri = sourceUri;
  if (rotation !== 0) {
    const rotated = await manipulateAsync(sourceUri, [{ rotate: rotation }], {
      compress: 0.95,
      format: SaveFormat.JPEG,
    });
    workingUri = rotated.uri;
  }
  const dims = await getImageDimensions(workingUri);
  const crop = computeCropRect({
    imgW: dims.width,
    imgH: dims.height,
    frameSize,
    scale,
    tx,
    ty,
  });
  const result = await manipulateAsync(
    workingUri,
    [
      {
        crop: {
          originX: crop.originX,
          originY: crop.originY,
          width: crop.size,
          height: crop.size,
        },
      },
      { resize: { width: AVATAR_OUTPUT_SIZE, height: AVATAR_OUTPUT_SIZE } },
    ],
    { compress: 0.86, format: SaveFormat.JPEG, base64: true }
  );
  if (result.base64) {
    return `data:image/jpeg;base64,${result.base64}`;
  }
  return result.uri;
}

/** Downscales a huge native/web photo so the full-frame source stays fast to pan & zoom. */
async function prepareFullSourceUri(rawUri: string): Promise<string> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const resp = await fetch(rawUri);
    const blob = await resp.blob();
    const rawDataUrl: string = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image'));
      reader.readAsDataURL(blob);
    });
    try {
      return await new Promise<string>((resolve) => {
        const img = new window.Image();
        img.onload = () => {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          const longest = Math.max(w, h);
          if (!longest || longest <= SOURCE_MAX_DIM) {
            resolve(rawDataUrl);
            return;
          }
          const ratio = SOURCE_MAX_DIM / longest;
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(w * ratio);
          canvas.height = Math.round(h * ratio);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawDataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.92));
        };
        img.onerror = () => resolve(rawDataUrl);
        img.src = rawDataUrl;
      });
    } catch {
      return rawDataUrl;
    }
  }

  try {
    const dims = await getImageDimensions(rawUri);
    const longest = Math.max(dims.width, dims.height);
    if (longest > SOURCE_MAX_DIM) {
      const action =
        dims.width >= dims.height
          ? { resize: { width: SOURCE_MAX_DIM } }
          : { resize: { height: SOURCE_MAX_DIM } };
      const resized = await manipulateAsync(rawUri, [action], {
        compress: 0.92,
        format: SaveFormat.JPEG,
      });
      return resized.uri;
    }
  } catch {
    // fall back to original cached URI
  }

  if (rawUri.startsWith('file://')) return rawUri;
  const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (!baseDir) return rawUri;
  const dest = `${baseDir}avatar-src-${Date.now()}.jpg`;
  await FileSystem.copyAsync({ from: rawUri, to: dest }).catch(() => {});
  return dest;
}

/**
 * Opens device file/photo picker and returns both an initial 320x320 center-cropped JPEG
 * (`uri`) and the full-frame `sourceUri` so the user can pan/zoom/rotate in Adjust.
 */
export async function pickImageAssetWithSource(): Promise<PickedPhotoResult | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'image/*',
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  const sourceUri = await prepareFullSourceUri(asset.uri);
  const uri = await cropAndExportAvatar({
    sourceUri,
    rotation: 0,
    frameSize: AVATAR_OUTPUT_SIZE,
    scale: 1,
    tx: 0,
    ty: 0,
  });
  return { uri, sourceUri };
}

/**
 * Legacy single-string helper: returns the square-cropped avatar URI/data URL.
 */
export async function pickImageAssetAsUri(): Promise<string | null> {
  const res = await pickImageAssetWithSource();
  return res?.uri ?? null;
}
