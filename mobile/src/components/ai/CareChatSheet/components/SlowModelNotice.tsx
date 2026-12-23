import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ai } from '../../../../ai/i18n';
import { modelManager } from '../../../../ai/model/modelRuntime';
import { dismissSlowHint } from '../../../../ai/model/speedCheck';
import { setAiState, useAiState } from '../../../../ai/store';
import type { Language } from '../../../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../../../theme';

/** Shown after the Full model answered slowly on this phone: offers the Lite model. */
export function SlowModelNotice({ lang }: { lang: Language }) {
  const slow = useAiState((s) => s.slowModel);
  if (!slow) return null;
  return (
    <View style={styles.box} accessibilityRole="alert">
      <Ionicons name="speedometer-outline" size={18} color={PALETTE.warning.darker} />
      <Text style={styles.txt}>{ai(lang, 'slowModelHint')}</Text>
      <View style={styles.row}>
        <TouchableOpacity onPress={dismissSlowHint} accessibilityRole="button" style={styles.btn}>
          <Text style={styles.btnTxt}>{ai(lang, 'keepFullModel')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={async () => {
            setAiState({ slowModel: false });
            // Removing the Full model brings back the Lite / Full picker in this chat
            await modelManager.removeModel();
          }}
          accessibilityRole="button"
          style={[styles.btn, styles.btnPrimary]}
        >
          <Text style={[styles.btnTxt, styles.btnPrimaryTxt]}>{ai(lang, 'useLiteModel')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    marginHorizontal: 12,
    marginBottom: 6,
    padding: 10,
    borderRadius: RADII.md,
    backgroundColor: PALETTE.warning.lightest,
    gap: 6,
  },
  txt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 13, color: PALETTE.warning.darker },
  row: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  btn: {
    paddingHorizontal: 14,
    minHeight: 34,
    justifyContent: 'center',
    borderRadius: RADII.pill,
    borderWidth: 1.5,
    borderColor: COLORS.deepTeal,
    backgroundColor: '#FFFFFF',
  },
  btnPrimary: { backgroundColor: COLORS.deepTeal },
  btnTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: COLORS.deepTeal },
  btnPrimaryTxt: { color: '#FFFFFF' },
});
