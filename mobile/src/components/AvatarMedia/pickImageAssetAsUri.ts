import { Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';

/**
 * Opens device file/photo picker and returns a persistent/compact image URI
 * suitable for storing on profile or child records.
 */
export async function pickImageAssetAsUri(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: 'image/*',
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];

  if (Platform.OS === 'web') {
    const resp = await fetch(asset.uri);
    const blob = await resp.blob();
    const rawDataUrl: string = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image'));
      reader.readAsDataURL(blob);
    });
    // Downscale on web canvas to crisp 320x320 square JPEG so it stores quickly & reliably
    if (typeof document !== 'undefined') {
      try {
        return await new Promise<string>((resolve) => {
          const img = new window.Image();
          img.onload = () => {
            const dim = 320;
            const canvas = document.createElement('canvas');
            canvas.width = dim;
            canvas.height = dim;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(rawDataUrl);
              return;
            }
            const side = Math.min(img.width, img.height);
            const sx = Math.max(0, (img.width - side) / 2);
            const sy = Math.max(0, (img.height - side) / 2);
            ctx.drawImage(img, sx, sy, side, side, 0, 0, dim, dim);
            resolve(canvas.toDataURL('image/jpeg', 0.85));
          };
          img.onerror = () => resolve(rawDataUrl);
          img.src = rawDataUrl;
        });
      } catch {
        return rawDataUrl;
      }
    }
    return rawDataUrl;
  }

  // Native iOS/Android: inline base64 when under ~450 KB so backup & server sync keep it intact,
  // or copy into permanent documentDirectory for large photos.
  if (typeof asset.size === 'number' && asset.size <= 450_000) {
    const b64 = await FileSystem.readAsStringAsync(asset.uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const mime = asset.mimeType || 'image/jpeg';
    return `data:${mime};base64,${b64}`;
  }

  const baseDir = FileSystem.documentDirectory;
  if (!baseDir) return asset.uri;
  const dir = `${baseDir}alphamom-avatars/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
  const ext = (asset.name || 'photo.jpg').split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'jpg';
  const dest = `${dir}avatar-${Date.now()}.${ext}`;
  await FileSystem.copyAsync({ from: asset.uri, to: dest });
  return dest;
}
