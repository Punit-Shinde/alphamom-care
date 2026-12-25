import { useFields } from '../../../stores/useFields';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ai } from '../../../ai/i18n';
import type { Language } from '../../../i18n/translations';
import { COLORS, FONT_FAMILY } from '../../../theme';
import { PhotoViewer } from './PhotoViewer';

/** "View prescription" on a medicine or note that was made from a scanned photo. */
export function ViewPhotoLink({ photo, lang }: { photo?: string | null; lang: Language }) {
  const [{ open }, { open: setOpen }] = useFields(() => ({ open: false }));
  if (!photo) return null;
  return (
    <>
      <TouchableOpacity onPress={() => setOpen(true)} style={s.btn} accessibilityRole="button" hitSlop={6} testID="view-scan-photo">
        <Ionicons name="image-outline" size={15} color={COLORS.deepTeal} />
        <Text style={s.txt}>{ai(lang, 'sc_viewPhoto')}</Text>
      </TouchableOpacity>
      {open ? <PhotoViewer visible lang={lang} photo={photo} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

const s = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', marginTop: 6, paddingVertical: 2 },
  txt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12.5, color: COLORS.deepTeal, textDecorationLine: 'underline' },
});
