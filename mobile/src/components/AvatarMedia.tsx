import React from 'react';
import {
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ImageSourcePropType,
  type ImageStyle,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { ILLUSTRATIONS } from './CommonUI';
import { t, type Language } from '../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../theme';

export type BabyIllustrationVariant =
  | 'girl'
  | 'boy'
  | 'newborn'
  | 'bear'
  | 'bunny'
  | 'star'
  | 'cradle';

export interface AvatarPresetOption {
  id: string;
  label: string;
  imageSource?: ImageSourcePropType;
  babyVariant?: BabyIllustrationVariant;
}

export const MOM_AVATAR_PRESETS: AvatarPresetOption[] = [
  { id: 'preset:mom_hero', label: 'Mother', imageSource: ILLUSTRATIONS.heroMotherBaby },
  { id: 'preset:mom_pregnancy', label: 'Expecting', imageSource: ILLUSTRATIONS.pregnancy },
  { id: 'preset:mom_family', label: 'Family', imageSource: ILLUSTRATIONS.familyCare },
  { id: 'preset:mom_bloom', label: 'Bloom', imageSource: ILLUSTRATIONS.period },
];

export const BABY_AVATAR_PRESETS: AvatarPresetOption[] = [
  { id: 'preset:baby_classic', label: 'Classic', imageSource: ILLUSTRATIONS.childCare },
  { id: 'preset:baby_girl', label: 'Girl', babyVariant: 'girl' },
  { id: 'preset:baby_boy', label: 'Boy', babyVariant: 'boy' },
  { id: 'preset:baby_newborn', label: 'Newborn', babyVariant: 'newborn' },
  { id: 'preset:baby_bear', label: 'Teddy', babyVariant: 'bear' },
  { id: 'preset:baby_bunny', label: 'Bunny', babyVariant: 'bunny' },
  { id: 'preset:baby_star', label: 'Star', babyVariant: 'star' },
  { id: 'preset:baby_cradle', label: 'Lullaby', babyVariant: 'cradle' },
];

export function BabyAvatarSvg({
  variant,
  size = 56,
}: {
  variant: BabyIllustrationVariant;
  size?: number;
}) {
  if (variant === 'girl') {
    return (
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Rect width="100" height="100" fill="#FAF1EC" />
        <Circle cx="18" cy="22" r="3" fill="#F5B889" />
        <Circle cx="82" cy="24" r="2.5" fill="#72C4BE" />
        {/* Hair & Buns */}
        <Circle cx="24" cy="34" r="10" fill="#1F6366" />
        <Circle cx="76" cy="34" r="10" fill="#1F6366" />
        <Circle cx="50" cy="48" r="26" fill="#1F6366" />
        {/* Pink Bow */}
        <Circle cx="27" cy="26" r="6" fill="#F29CA8" />
        <Circle cx="21" cy="29" r="5" fill="#F29CA8" />
        <Circle cx="25" cy="28" r="2.5" fill="#FDFBF8" />
        {/* Face */}
        <Circle cx="24" cy="54" r="5" fill="#F6C8AE" />
        <Circle cx="76" cy="54" r="5" fill="#F6C8AE" />
        <Circle cx="50" cy="53" r="24" fill="#FBD5BE" />
        {/* Bangs */}
        <Path d="M26 44 Q42 29 52 38 Q63 29 74 44 Q64 26 50 26 Q35 26 26 44 Z" fill="#1F6366" />
        {/* Cheeks */}
        <Ellipse cx="36" cy="59" rx="5.2" ry="3.2" fill="#F29CA8" opacity={0.85} />
        <Ellipse cx="64" cy="59" rx="5.2" ry="3.2" fill="#F29CA8" opacity={0.85} />
        {/* Eyes & Smile */}
        <Circle cx="40" cy="51" r="3" fill="#1F6366" />
        <Circle cx="60" cy="51" r="3" fill="#1F6366" />
        <Circle cx="41" cy="50" r="1" fill="#FFFFFF" />
        <Circle cx="61" cy="50" r="1" fill="#FFFFFF" />
        <Path d="M44 61 Q50 67 56 61" stroke="#1F6366" strokeWidth="2.6" strokeLinecap="round" fill="none" />
        {/* Collar / Shirt */}
        <Path d="M27 88 Q29 75 50 75 Q71 75 73 88 Z" fill="#F29CA8" />
        <Path d="M41 75 Q50 82 59 75 Z" fill="#FDFBF8" />
      </Svg>
    );
  }

  if (variant === 'boy') {
    return (
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Rect width="100" height="100" fill="#CCEDE6" />
        <Circle cx="20" cy="24" r="3" fill="#F29CA8" />
        <Circle cx="81" cy="28" r="3" fill="#F5B889" />
        {/* Shoulders / Bib */}
        <Path d="M26 90 Q28 74 50 74 Q72 74 74 90 Z" fill="#1F6366" />
        <Path d="M38 74 Q50 87 62 74 Z" fill="#FDFBF8" />
        {/* Ears */}
        <Circle cx="24" cy="53" r="5.2" fill="#F6C8AE" />
        <Circle cx="76" cy="53" r="5.2" fill="#F6C8AE" />
        {/* Face */}
        <Circle cx="50" cy="52" r="24.5" fill="#FBD5BE" />
        {/* Hair & Curl */}
        <Path d="M26 45 Q29 24 52 24 Q72 25 74 44 Q64 31 50 32 Q35 32 26 45 Z" fill="#1F6366" />
        <Path d="M48 25 Q54 15 62 21 Q55 25 53 28 Z" fill="#1F6366" />
        {/* Cheeks */}
        <Ellipse cx="36" cy="58" rx="5.2" ry="3.2" fill="#F29CA8" opacity={0.85} />
        <Ellipse cx="64" cy="58" rx="5.2" ry="3.2" fill="#F29CA8" opacity={0.85} />
        {/* Eyes & Smile */}
        <Circle cx="40" cy="50" r="3" fill="#1F6366" />
        <Circle cx="60" cy="50" r="3" fill="#1F6366" />
        <Circle cx="41" cy="49" r="1" fill="#FFFFFF" />
        <Circle cx="61" cy="49" r="1" fill="#FFFFFF" />
        <Path d="M44 60 Q50 66 56 60" stroke="#1F6366" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      </Svg>
    );
  }

  if (variant === 'newborn') {
    return (
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Rect width="100" height="100" fill="#FBF1E5" />
        <Circle cx="22" cy="23" r="2.8" fill="#F29CA8" />
        <Circle cx="78" cy="24" r="3" fill="#72C4BE" />
        {/* Swaddle body */}
        <Ellipse cx="50" cy="70" rx="22" ry="18" fill="#FDFBF8" />
        <Path d="M31 66 Q50 78 69 66" stroke="#F29CA8" strokeWidth="4" fill="none" strokeLinecap="round" />
        <Path d="M34 75 Q50 85 66 75" stroke="#CBECE8" strokeWidth="4" fill="none" strokeLinecap="round" />
        {/* Hood / Bonnet */}
        <Circle cx="50" cy="42" r="23" fill="#CBECE8" />
        <Circle cx="50" cy="44" r="18" fill="#FBD5BE" />
        <Path d="M45 30 Q51 24 55 31" stroke="#1F6366" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        {/* Closed happy sleeping eyes */}
        <Path d="M39 44 Q42.5 47 46 44" stroke="#1F6366" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        <Path d="M54 44 Q57.5 47 61 44" stroke="#1F6366" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        <Ellipse cx="38" cy="49" rx="4" ry="2.5" fill="#F29CA8" opacity={0.85} />
        <Ellipse cx="62" cy="49" rx="4" ry="2.5" fill="#F29CA8" opacity={0.85} />
        <Path d="M47 53 Q50 56 53 53" stroke="#1F6366" strokeWidth="2" strokeLinecap="round" fill="none" />
      </Svg>
    );
  }

  if (variant === 'bear') {
    return (
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Rect width="100" height="100" fill="#FBF1E5" />
        <Circle cx="24" cy="20" r="2.8" fill="#72C4BE" />
        <Circle cx="80" cy="24" r="2.5" fill="#F29CA8" />
        {/* Ears */}
        <Circle cx="29" cy="33" r="11" fill="#F5B889" />
        <Circle cx="29" cy="33" r="6" fill="#FDFBF8" />
        <Circle cx="71" cy="33" r="11" fill="#F5B889" />
        <Circle cx="71" cy="33" r="6" fill="#FDFBF8" />
        {/* Head */}
        <Circle cx="50" cy="54" r="27" fill="#F5B889" />
        {/* Snout */}
        <Ellipse cx="50" cy="61" rx="12" ry="9.5" fill="#FDFBF8" />
        {/* Nose & Smile */}
        <Ellipse cx="50" cy="57" rx="4.2" ry="3" fill="#1F6366" />
        <Path d="M46 64 Q50 67.5 54 64" stroke="#1F6366" strokeWidth="2.2" strokeLinecap="round" fill="none" />
        {/* Eyes & Blush */}
        <Circle cx="39" cy="49" r="3" fill="#1F6366" />
        <Circle cx="61" cy="49" r="3" fill="#1F6366" />
        <Ellipse cx="32" cy="56" rx="4.5" ry="2.8" fill="#F29CA8" opacity={0.8} />
        <Ellipse cx="68" cy="56" rx="4.5" ry="2.8" fill="#F29CA8" opacity={0.8} />
      </Svg>
    );
  }

  if (variant === 'bunny') {
    return (
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Rect width="100" height="100" fill="#FAF1EC" />
        {/* Ears */}
        <Ellipse cx="38" cy="28" rx="7.5" ry="18" transform="rotate(-10 38 28)" fill="#FDFBF8" />
        <Ellipse cx="38" cy="28" rx="4" ry="12" transform="rotate(-10 38 28)" fill="#F29CA8" />
        <Ellipse cx="62" cy="28" rx="7.5" ry="18" transform="rotate(10 62 28)" fill="#FDFBF8" />
        <Ellipse cx="62" cy="28" rx="4" ry="12" transform="rotate(10 62 28)" fill="#F29CA8" />
        {/* Face */}
        <Ellipse cx="50" cy="60" rx="25" ry="22" fill="#FDFBF8" />
        <Ellipse cx="35" cy="63" rx="4.8" ry="3" fill="#F29CA8" opacity={0.75} />
        <Ellipse cx="65" cy="63" rx="4.8" ry="3" fill="#F29CA8" opacity={0.75} />
        <Circle cx="40" cy="57" r="2.8" fill="#1F6366" />
        <Circle cx="60" cy="57" r="2.8" fill="#1F6366" />
        <Path d="M47 63 L53 63 L50 66 Z" fill="#F29CA8" />
        <Path d="M45 69 Q50 73 55 69" stroke="#1F6366" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      </Svg>
    );
  }

  if (variant === 'star') {
    return (
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Rect width="100" height="100" fill="#EFEFF9" />
        <Circle cx="22" cy="24" r="3" fill="#72C4BE" />
        <Circle cx="80" cy="76" r="3" fill="#F29CA8" />
        {/* Star */}
        <Path
          d="M50 16 L60 36 L82 39 L66 55 L70 77 L50 66 L30 77 L34 55 L18 39 L40 36 Z"
          fill="#F5B889"
          stroke="#F5B889"
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <Ellipse cx="40" cy="53" rx="4" ry="2.5" fill="#F29CA8" opacity={0.85} />
        <Ellipse cx="60" cy="53" rx="4" ry="2.5" fill="#F29CA8" opacity={0.85} />
        <Circle cx="43" cy="48" r="2.6" fill="#1F6366" />
        <Circle cx="57" cy="48" r="2.6" fill="#1F6366" />
        <Path d="M46 56 Q50 60 54 56" stroke="#1F6366" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      </Svg>
    );
  }

  // variant === 'cradle'
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect width="100" height="100" fill="#CCEDE6" />
      {/* Crescent moon */}
      <Path
        d="M58 21 A27 27 0 1 0 79 64 A21 21 0 1 1 58 21 Z"
        fill="#F5B889"
      />
      {/* Twinkling star & heart */}
      <Path
        d="M65 36 L68 43 L75 45 L69 50 L71 57 L65 53 L59 57 L61 50 L55 45 L62 43 Z"
        fill="#FDFBF8"
      />
      <Circle cx="76" cy="27" r="3" fill="#F29CA8" />
      <Circle cx="24" cy="29" r="2.5" fill="#FDFBF8" />
    </Svg>
  );
}

const PRESET_MAP: Record<string, AvatarPresetOption> = Object.fromEntries(
  [...MOM_AVATAR_PRESETS, ...BABY_AVATAR_PRESETS].map((p) => [p.id, p])
);

/**
 * Renders either a user-uploaded photo URI, a built-in illustration preset,
 * or a fallback image in a consistent rounded-square container.
 */
export function ProfileAvatar({
  value,
  size = 44,
  borderRadius = 14,
  fallback = ILLUSTRATIONS.heroMotherBaby,
  style,
}: {
  value?: string | null;
  size?: number;
  borderRadius?: number;
  fallback?: ImageSourcePropType;
  style?: StyleProp<ViewStyle>;
}) {
  const trimmed = (value || '').trim();
  const preset = trimmed ? PRESET_MAP[trimmed] : undefined;

  if (preset?.babyVariant) {
    return (
      <View
        style={[
          {
            width: size,
            height: size,
            borderRadius,
            overflow: 'hidden',
            backgroundColor: '#FFF3E8',
          },
          style,
        ]}
      >
        <BabyAvatarSvg variant={preset.babyVariant} size={size} />
      </View>
    );
  }

  const imgSource: ImageSourcePropType = preset?.imageSource
    ? preset.imageSource
    : trimmed
      ? { uri: trimmed }
      : fallback;

  return (
    <Image
      source={imgSource}
      style={[
        {
          width: size,
          height: size,
          borderRadius,
          backgroundColor: COLORS.softAqua,
        },
        style as StyleProp<ImageStyle>,
      ]}
      resizeMode="cover"
    />
  );
}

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

/**
 * Reusable photo upload + illustration selector grid for Add/Edit Profile and Add/Edit Child modals.
 */
export function AvatarPickerSection({
  lang,
  label,
  value,
  presets,
  defaultPresetId,
  onChange,
}: {
  lang: Language;
  label: string;
  value: string;
  presets: AvatarPresetOption[];
  defaultPresetId: string;
  onChange: (next: string) => void;
}) {
  const effectiveValue = value || defaultPresetId;
  const fallbackImg = presets[0]?.imageSource || ILLUSTRATIONS.childCare;

  const handleUpload = async () => {
    try {
      const picked = await pickImageAssetAsUri();
      if (picked) onChange(picked);
    } catch {
      // ignore cancelled/failed picker gently
    }
  };

  return (
    <View style={styles.pickerWrap}>
      <Text style={styles.pickerLabel}>{label}</Text>
      <View style={styles.previewRow}>
        <ProfileAvatar
          value={effectiveValue}
          size={58}
          borderRadius={16}
          fallback={fallbackImg}
        />
        <View style={styles.previewBtns}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handleUpload}
            accessibilityRole="button"
            style={styles.uploadBtn}
          >
            <Ionicons name="cloud-upload-outline" size={15} color={COLORS.deepTeal} />
            <Text style={styles.uploadBtnTxt}>{t(lang, 'uploadPhotoBtn')}</Text>
          </TouchableOpacity>
          {effectiveValue !== defaultPresetId ? (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => onChange(defaultPresetId)}
              accessibilityRole="button"
              style={styles.resetBtn}
            >
              <Text style={styles.resetBtnTxt}>{t(lang, 'resetPhotoBtn')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <Text style={styles.illusRowLabel}>{t(lang, 'chooseIllustrationLabel')}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.illusScroll}
      >
        {presets.map((preset) => {
          const active = effectiveValue === preset.id;
          return (
            <TouchableOpacity
              key={preset.id}
              activeOpacity={0.82}
              onPress={() => onChange(preset.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={preset.label}
              style={[styles.illusTile, active && styles.illusTileActive]}
            >
              <ProfileAvatar
                value={preset.id}
                size={46}
                borderRadius={12}
                fallback={fallbackImg}
              />
              <Text style={[styles.illusLabel, active && styles.illusLabelActive]} numberOfLines={1}>
                {preset.label}
              </Text>
              {active ? (
                <View style={styles.checkDot}>
                  <Ionicons name="checkmark" size={10} color="#FFFFFF" />
                </View>
              ) : null}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  pickerWrap: {
    marginBottom: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  pickerLabel: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 13,
    color: COLORS.ink,
    marginBottom: 8,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 10,
  },
  previewBtns: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.softAqua,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
  },
  uploadBtnTxt: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12.5,
    color: COLORS.deepTeal,
  },
  resetBtn: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: RADII.sm,
    backgroundColor: PALETTE.grey[100],
    borderWidth: 1,
    borderColor: PALETTE.grey[300],
  },
  resetBtnTxt: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
    color: PALETTE.grey[700],
  },
  illusRowLabel: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12,
    color: PALETTE.grey[700],
    marginBottom: 6,
  },
  illusScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  illusTile: {
    width: 62,
    padding: 5,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    borderColor: PALETTE.grey[200],
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    position: 'relative',
  },
  illusTileActive: {
    borderColor: COLORS.deepTeal,
    backgroundColor: COLORS.softAqua,
  },
  illusLabel: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 10.5,
    color: PALETTE.grey[700],
    marginTop: 4,
  },
  illusLabelActive: {
    fontFamily: FONT_FAMILY.bold,
    color: COLORS.deepTeal,
  },
  checkDot: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.deepTeal,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
