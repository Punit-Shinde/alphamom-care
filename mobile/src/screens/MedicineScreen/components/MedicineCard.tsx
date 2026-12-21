import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { PillBadge } from '../../../components/CommonUI';
import { t, translateFoodInstruction, translateRouteOfAdmin, type Language } from '../../../i18n/translations';
import { COLORS, PALETTE } from '../../../theme';
import { FREQUENCY_OPTIONS, MEDICINE_FORMS } from '../utils';
import { styles } from '../styles';
import { formatDoseAmount } from '../doseUnits';

export function MedicineCard({
  m,
  lang,
  formatDate,
  formatTimeWithTag,
  onEdit,
  onPauseResume,
  onDelete,
}: {
  m: any;
  lang: Language;
  formatDate: (iso: string) => string;
  formatTimeWithTag: (hhmm: string) => string;
  onEdit: (m: any) => void;
  onPauseResume: (target: { medicine: any; mode: 'pause' | 'resume' }) => void;
  onDelete: (id: string, name: string) => void;
}) {
  const isCompletedOrDone = m.status === 'completed' || m.status === 'discontinued';
  return (
    <View style={styles.subPageItemCard}>
      <View style={styles.rowBetween}>
        <Text style={[styles.bold, { flex: 1 }]}>
          {m.medicineName} ({m.strength})
        </Text>
        <PillBadge label={translateFoodInstruction(lang, m.foodInstruction, m.foodInstructionLabel)} tone="peach" />
      </View>
      <Text style={styles.meta}>
        {formatDoseAmount(lang, m.quantityValue, m.quantityUnit)} •{' '}
        {(MEDICINE_FORMS as readonly string[]).includes(m.displayForm)
          ? t(lang, `medForm_${m.displayForm}` as any)
          : m.displayForm}{' '}
        {m.routeOfAdministration ? `• ${translateRouteOfAdmin(lang, m.routeOfAdministration)} ` : ''}
        •{' '}
        {FREQUENCY_OPTIONS.some((fr) => fr.key === m.frequencyType)
          ? t(lang, `freq_${m.frequencyType}` as any)
          : m.frequencyType.replace(/_/g, ' ')}
      </Text>
      {m.forMemberName ? (
        <Text style={styles.meta}>
          {t(lang, 'medForWhomLabel')} {m.forMemberName}
        </Text>
      ) : null}
      <Text style={styles.meta}>
        {formatDate(m.startDate)} → {formatDate(m.endDate)} • {t(lang, 'reminderTimes')}:{' '}
        {(m.reminderTimes || []).map((rt: string) => formatTimeWithTag(rt)).join(', ')}
      </Text>
      {m.doctorName ? (
        <Text style={styles.meta}>
          {t(lang, 'doctorName')}: {m.doctorName}
        </Text>
      ) : null}
      {m.statusReason ? (
        <Text style={styles.meta}>
          {t(lang, 'statusReasonLabel')}: {m.statusReason}
        </Text>
      ) : null}
      <View style={styles.actRow}>
        {!isCompletedOrDone ? (
          <TouchableOpacity
            onPress={() => onEdit(m)}
            accessibilityRole="button"
            style={[styles.actBtn, { backgroundColor: COLORS.softAqua }]}
          >
            <Text style={[styles.actTxt, { color: COLORS.deepTeal }]}>{t(lang, 'edit')}</Text>
          </TouchableOpacity>
        ) : null}
        {m.status === 'active' ? (
          <TouchableOpacity
            onPress={() => onPauseResume({ medicine: m, mode: 'pause' })}
            accessibilityRole="button"
            style={[styles.actBtn, { backgroundColor: PALETTE.warning.lighter }]}
          >
            <Text style={[styles.actTxt, { color: PALETTE.warning.darker }]}>{t(lang, 'pauseReminders')}</Text>
          </TouchableOpacity>
        ) : m.status === 'paused' ? (
          <TouchableOpacity
            onPress={() => onPauseResume({ medicine: m, mode: 'resume' })}
            accessibilityRole="button"
            style={[styles.actBtn, { backgroundColor: PALETTE.success.lighter }]}
          >
            <Text style={[styles.actTxt, { color: PALETTE.success.darker }]}>{t(lang, 'resumeReminders')}</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          onPress={() => onDelete(m.id, m.medicineName)}
          accessibilityRole="button"
          style={[styles.actBtn, { backgroundColor: PALETTE.error.lighter }]}
        >
          <Text style={[styles.actTxt, { color: PALETTE.error.darker }]}>{t(lang, 'delete')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
