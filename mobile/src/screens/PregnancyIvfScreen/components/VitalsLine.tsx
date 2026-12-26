import React from 'react';
import { Text, View } from 'react-native';
import { isHighBloodPressure } from '@shared/vitals';
import { PillBadge } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS, FONT_FAMILY } from '../../../theme';
import { styles } from '../styles';

/** Weight, BP and sugar of one record with short labels; a high BP is red with a "High" badge. */
export function VitalsLine({ lang, r }: { lang: Language; r: any }) {
  const high = isHighBloodPressure(r.bloodPressure);
  const weight = String(r.weightKg ?? '').trim();
  const sugar = String(r.bloodSugar ?? '').trim();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6, marginTop: 2 }}>
      <Text style={styles.muted}>
        {t(lang, 'vitalWeightShort')}: {weight ? `${weight} kg` : '—'} • {t(lang, 'vitalBpShort')}:{' '}
        <Text style={high ? { color: COLORS.danger, fontFamily: FONT_FAMILY.bold } : undefined}>{r.bloodPressure || '—'}</Text>
        {' '}• {t(lang, 'vitalSugarShort')}: {sugar ? `${sugar} mg/dL` : '—'}
      </Text>
      {high ? <PillBadge label={t(lang, 'vitalHigh')} tone="danger" size="sm" /> : null}
    </View>
  );
}
