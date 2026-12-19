import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, Footnote, PillBadge, SectionTitle } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS, PALETTE } from '../../../theme';
import { styles } from '../styles';

export function FertilityWindowCard({
  lang,
  estimates,
  formatDate,
}: {
  lang: Language;
  estimates: any;
  formatDate: (value: string | null | undefined) => string;
}) {
  return (
    <Card>
      <SectionTitle
        title={t(lang, 'fertilityWindowTitle')}
        subtitle={t(lang, 'fertilityWindowSub')}
        right={<PillBadge label={t(lang, 'estimatesOnlyLabel')} tone="pink" />}
      />
      <View style={styles.windowGrid}>
        <View style={[styles.windowTile, { backgroundColor: COLORS.lavender }]}>
          <Ionicons name="flower-outline" size={18} color={COLORS.lavenderDeep} />
          <Text style={styles.windowLabel}>{t(lang, 'estimatedOvulation')}</Text>
          <Text style={styles.windowDate}>{formatDate(estimates.estimatedOvulationDate)}</Text>
        </View>
        <View style={[styles.windowTile, { backgroundColor: PALETTE.success.lightest }]}>
          <Ionicons name="leaf-outline" size={18} color={PALETTE.success.dark} />
          <Text style={styles.windowLabel}>{t(lang, 'estimatedFertileWindow')}</Text>
          <Text style={styles.windowDate}>
            {formatDate(estimates.estimatedFertileWindowStart)} →{' '}
            {formatDate(estimates.estimatedFertileWindowEnd)}
          </Text>
        </View>
        <View style={[styles.windowTile, { backgroundColor: '#FEF4F6' }]}>
          <Ionicons name="calendar-clear-outline" size={18} color={COLORS.pinkDeep} />
          <Text style={styles.windowLabel}>{t(lang, 'expectedNextPeriod')}</Text>
          <Text style={styles.windowDate}>{formatDate(estimates.expectedNextPeriodDate)}</Text>
        </View>
      </View>
      <Footnote text={t(lang, 'estimatesNotMedical')} style={{ marginTop: 10, marginBottom: 0 }} />
    </Card>
  );
}
