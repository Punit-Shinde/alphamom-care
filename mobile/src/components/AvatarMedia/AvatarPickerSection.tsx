import { useFields, field } from '../../stores/useFields';
import { showAppAlert } from '../CommonUI/appAlertStore';

import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ILLUSTRATIONS } from '../CommonUI';
import { t, type Language } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';
import { PhotoAdjustModal } from './PhotoAdjustModal';
import { pickImageAssetWithSource } from './pickImageAssetAsUri';
import { ProfileAvatar } from './ProfileAvatar';
import { PRESET_MAP, type AvatarPresetOption } from './utils';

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
  const isCustomPhoto = Boolean(effectiveValue) && !PRESET_MAP[effectiveValue];
  // Keeps the uncropped full-frame URI during the current edit session so Adjust can pan/zoom freely
  const [{ rawSourceUri, adjustOpen }, { rawSourceUri: setRawSourceUri, adjustOpen: setAdjustOpen }] = useFields(() => ({ rawSourceUri: field<string | null>(null), adjustOpen: false }));

  const handleUpload = async () => {
    try {
      const picked = await pickImageAssetWithSource();
      if (picked) {
        setRawSourceUri(picked.sourceUri);
        // A centred crop is kept at once; the adjuster opens straight away to move, zoom or rotate
        // it (Cancel keeps the centred crop)
        onChange(picked.uri);
        setAdjustOpen(true);
      }
    } catch {
      showAppAlert({ title: t(lang, 'actionFailed') });
    }
  };

  return (
    <View style={styles.pickerWrap}>
      <Text style={styles.pickerLabel}>{label}</Text>
      <View style={styles.previewRow}>
        <TouchableOpacity
          activeOpacity={isCustomPhoto ? 0.8 : 1}
          disabled={!isCustomPhoto}
          onPress={() => setAdjustOpen(true)}
          accessibilityRole={isCustomPhoto ? 'button' : undefined}
          accessibilityLabel={isCustomPhoto ? t(lang, 'adjustPhotoTitle') : undefined}
        >
          <ProfileAvatar
            value={effectiveValue}
            size={58}
            borderRadius={16}
            fallback={fallbackImg}
          />
          {isCustomPhoto ? (
            <View style={styles.previewEditBadge}>
              <Ionicons name="crop" size={11} color="#FFFFFF" />
            </View>
          ) : null}
        </TouchableOpacity>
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
          {isCustomPhoto ? (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setAdjustOpen(true)}
              accessibilityRole="button"
              style={styles.uploadBtn}
            >
              <Ionicons name="crop-outline" size={15} color={COLORS.deepTeal} />
              <Text style={styles.uploadBtnTxt}>{t(lang, 'adjustPhotoBtn')}</Text>
            </TouchableOpacity>
          ) : null}
          {effectiveValue !== defaultPresetId ? (
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                setRawSourceUri(null);
                onChange(defaultPresetId);
              }}
              accessibilityRole="button"
              style={styles.resetBtn}
            >
              <Text style={styles.resetBtnTxt}>{t(lang, 'resetPhotoBtn')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <PhotoAdjustModal
        visible={adjustOpen}
        lang={lang}
        sourceUri={rawSourceUri || (isCustomPhoto ? effectiveValue : null)}
        onCancel={() => setAdjustOpen(false)}
        onApply={(croppedUri) => {
          setAdjustOpen(false);
          onChange(croppedUri);
        }}
      />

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
              onPress={() => {
                setRawSourceUri(null);
                onChange(preset.id);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={t(lang, preset.labelKey)}
              style={[styles.illusTile, active && styles.illusTileActive]}
            >
              <ProfileAvatar
                value={preset.id}
                size={46}
                borderRadius={12}
                fallback={fallbackImg}
              />
              {/* Two lines and a wider tile, so longer names ("Expecting", Hindi / Marathi) are not cut */}
              <Text style={[styles.illusLabel, active && styles.illusLabelActive]} numberOfLines={2}>
                {t(lang, preset.labelKey)}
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
  previewEditBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.deepTeal,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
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
    width: 72,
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
    textAlign: 'center',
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
