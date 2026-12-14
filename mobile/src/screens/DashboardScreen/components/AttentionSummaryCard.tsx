import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, PillBadge, SectionTitle } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS, PALETTE } from '../../../theme';
import { styles } from '../styles';

export function AttentionSummaryCard({
  lang,
  allCaughtUp,
  pendingCount,
  missedCount,
  dueVaxCount,
  openAttentionSubPage,
}: {
  lang: Language;
  allCaughtUp: boolean;
  pendingCount: number;
  missedCount: number;
  dueVaxCount: number;
  openAttentionSubPage: (section: 'pending' | 'missed' | 'vaccines') => void;
}) {
  return (
    <Card style={styles.attentionCard}>
      <SectionTitle
        title={t(lang, 'needsAttentionToday')}
        subtitle={t(lang, 'tapChipForDetails')}
        right={allCaughtUp ? <PillBadge label={t(lang, 'allCaughtUpToday')} tone="success" /> : undefined}
      />

      <View style={styles.statusChipsRow}>
        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => openAttentionSubPage('pending')}
          accessibilityRole="button"
          style={[styles.statusChip, { backgroundColor: PALETTE.warning.lightest, borderColor: PALETTE.warning.lighter }]}
        >
          <Ionicons name="hourglass-outline" size={16} color={PALETTE.warning.darker} />
          <Text style={[styles.statusNum, { color: PALETTE.warning.darker }]}>{pendingCount}</Text>
          <Text style={styles.statusLbl} numberOfLines={1}>{t(lang, 'pendingDoses')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => openAttentionSubPage('missed')}
          accessibilityRole="button"
          style={[styles.statusChip, { backgroundColor: PALETTE.error.lightest, borderColor: PALETTE.error.lighter }]}
        >
          <Ionicons name="alert-circle-outline" size={16} color={PALETTE.error.darker} />
          <Text style={[styles.statusNum, { color: PALETTE.error.darker }]}>{missedCount}</Text>
          <Text style={styles.statusLbl} numberOfLines={1}>{t(lang, 'missedDoses')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.75}
          onPress={() => openAttentionSubPage('vaccines')}
          accessibilityRole="button"
          style={[styles.statusChip, { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder }]}
        >
          <Ionicons name="shield-checkmark-outline" size={16} color={COLORS.deepTeal} />
          <Text style={[styles.statusNum, { color: COLORS.deepTeal }]}>{dueVaxCount}</Text>
          <Text style={styles.statusLbl} numberOfLines={1}>{t(lang, 'vaccineDueLabel')}</Text>
        </TouchableOpacity>
      </View>
    </Card>
  );
}
