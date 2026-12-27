import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { IconLabel, OwnerChip, PillBadge } from '../../../components/CommonUI';
import { medicineFormIcon, type AppIconName } from '../../../utils/appIcons';
import { t, translateFoodInstruction, type Language } from '../../../i18n/translations';
import { doseOwner, medicineSummaryParts, medicineTitle } from '../../../utils/doseDisplay';
import { HEADER_DIVIDER, COLORS, PALETTE } from '../../../theme';
import { FREQUENCY_OPTIONS } from '../utils';
import { styles } from '../styles';
import { ViewPhotoLink } from '../../../components/ai/ScanStudio/ViewPhotoLink';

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
        <View style={{ flex: 1 }}>
          <IconLabel icon={medicineFormIcon(m.form)} size={18} label={medicineTitle(m.medicineName, m.strength)} textStyle={styles.bold} />
        </View>
        <PillBadge
          icon={`food_${m.foodInstruction || 'no_instruction'}` as AppIconName}
          label={translateFoodInstruction(lang, m.foodInstruction, m.foodInstructionLabel)}
          tone="peach"
        />
      </View>
      {/* Whose medicine, first and in colour: several children's medicines share this list */}
      <View style={[HEADER_DIVIDER, { marginTop: 4, marginBottom: 6 }]}>
        <OwnerChip owner={doseOwner(lang, m)} />
      </View>
      <Text style={styles.meta}>
        {[
          ...medicineSummaryParts(lang, m),
          FREQUENCY_OPTIONS.some((fr) => fr.key === m.frequencyType)
            ? t(lang, `freq_${m.frequencyType}` as any)
            : m.frequencyType.replace(/_/g, ' '),
        ].join(' • ')}
      </Text>
      <Text style={styles.meta}>
        {formatDate(m.startDate)} → {m.ongoing ? t(lang, 'lengthOngoing' as any) : formatDate(m.endDate)} • {t(lang, 'reminderTimes')}:{' '}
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
      {/* Made from a scanned prescription: the photo is kept with it */}
      <ViewPhotoLink photo={m.photoUri} lang={lang} />
      <View style={styles.actRow}>
        {!isCompletedOrDone ? (
          <TouchableOpacity
            onPress={() => onEdit(m)}
            accessibilityRole="button"
            style={[styles.actBtn, { backgroundColor: COLORS.softAqua }]}
          >
            <IconLabel icon="edit" color={COLORS.deepTeal} label={t(lang, 'edit')} textStyle={[styles.actTxt, { color: COLORS.deepTeal }]} />
          </TouchableOpacity>
        ) : null}
        {m.status === 'active' ? (
          <TouchableOpacity
            onPress={() => onPauseResume({ medicine: m, mode: 'pause' })}
            accessibilityRole="button"
            style={[styles.actBtn, { backgroundColor: PALETTE.warning.lighter }]}
          >
            <IconLabel
              icon="pause"
              color={PALETTE.warning.darker}
              label={t(lang, 'pauseReminders')}
              textStyle={[styles.actTxt, { color: PALETTE.warning.darker }]}
            />
          </TouchableOpacity>
        ) : m.status === 'paused' ? (
          <TouchableOpacity
            onPress={() => onPauseResume({ medicine: m, mode: 'resume' })}
            accessibilityRole="button"
            style={[styles.actBtn, { backgroundColor: PALETTE.success.lighter }]}
          >
            <IconLabel
              icon="resume"
              color={PALETTE.success.darker}
              label={t(lang, 'resumeReminders')}
              textStyle={[styles.actTxt, { color: PALETTE.success.darker }]}
            />
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          onPress={() => onDelete(m.id, m.medicineName)}
          accessibilityRole="button"
          style={[styles.actBtn, { backgroundColor: PALETTE.error.lighter }]}
        >
          <IconLabel
            icon="delete"
            color={PALETTE.error.darker}
            label={t(lang, 'delete')}
            textStyle={[styles.actTxt, { color: PALETTE.error.darker }]}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}
