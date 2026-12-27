import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { getTodayIstDate } from '@shared/dateUtils';
import { IconLabel, OwnerChip, PillBadge } from '../../../components/CommonUI';
import {
  DoseActionButton,
  DoseActionGate,
  DoseDayHeader,
  doseDayLabel,
  groupDosesByDay,
} from '../../../components/DoseActionModals';
import { t, translateFoodInstruction, translateStatusLabel, type Language } from '../../../i18n/translations';
import { PALETTE, RECORD_DIVIDER } from '../../../theme';
import { doseAmountLine, doseOwner, medicineTitle } from '../../../utils/doseDisplay';
import { medicineFormIcon, statusIcon } from '../../../utils/appIcons';
import { styles } from '../styles';

/**
 * The Missed Doses list on Needs Attention, one heading per day. Today's missed doses are full
 * cards. Earlier days are compact rows under an "Earlier days" bar that can clear them all.
 *
 * Earlier doses still offer Taken, as a secondary button: she may have taken a dose and only
 * forgotten to log it, and logging it late (with the time) keeps her history true.
 */
export function missedDoseNodes({
  lang,
  missedDoses,
  formatDate,
  formatTimeWithSlot,
  onTakenLate,
  onSkip,
  onClearEarlier,
}: {
  lang: Language;
  missedDoses: any[];
  formatDate: (value: string) => string;
  formatTimeWithSlot: (hhmm: string, lang: Language) => string;
  onTakenLate: (dose: any) => void;
  onSkip: (dose: any) => void;
  onClearEarlier: (doses: any[]) => void;
}): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const today = getTodayIstDate();
  const hasChild = missedDoses.some((d) => doseOwner(lang, d).key !== 'self');
  const days = groupDosesByDay(missedDoses);
  const todays = days.filter((g) => g.date >= today);
  const earlier = days.filter((g) => g.date < today);
  const earlierDoses = earlier.flatMap((g) => g.items);

  for (const day of todays) {
    nodes.push(<DoseDayHeader key={`att-miss-day-${day.date}`} label={doseDayLabel(lang, day.date, formatDate)} count={day.items.length} />);
    for (const d of day.items) {
      nodes.push(
        <View key={`att-miss-${d.id}`} style={styles.subPageItemCard}>
          <View style={styles.subPageCardTop}>
            <Text style={styles.subPageTime}>{formatTimeWithSlot(d.scheduledTime, lang)}</Text>
            <PillBadge icon={statusIcon(d.status)} label={translateStatusLabel(lang, d.status)} tone="danger" />
          </View>
          {hasChild ? <OwnerChip owner={doseOwner(lang, d)} /> : null}
          <IconLabel
            icon={medicineFormIcon(d.form)}
            size={18}
            label={`${medicineTitle(d.medicineName, d.strength)} • ${doseAmountLine(lang, d.quantity, d.form)}`}
            textStyle={styles.doseTitle}
          />
          <Text style={styles.doseMeta}>{translateFoodInstruction(lang, d.foodInstruction, d.foodInstructionLabel)}</Text>
          <View style={RECORD_DIVIDER} />
          {d.notes ? <Text style={styles.doseNote}>{d.notes}</Text> : null}
          <DoseActionGate id={d.id} style={styles.doseActions}>
            <TouchableOpacity onPress={() => onTakenLate(d)} accessibilityRole="button" style={[styles.actBtn, styles.actPrimaryBtn]}>
              <IconLabel icon="status_taken" color="#FFFFFF" label={t(lang, 'taken')} textStyle={[styles.actTxt, { color: '#FFFFFF' }]} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => onSkip(d)} accessibilityRole="button" style={[styles.actBtn, styles.actCancelBtn]}>
              <IconLabel icon="status_skipped" color={PALETTE.grey[700]} label={t(lang, 'skip')} textStyle={[styles.actTxt, { color: PALETTE.grey[700] }]} />
            </TouchableOpacity>
          </DoseActionGate>
        </View>
      );
    }
  }

  if (earlierDoses.length > 0) {
    nodes.push(
      <View key="att-miss-earlier" style={styles.missedEarlierBar}>
        <Text style={styles.missedEarlierTxt}>
          {t(lang, 'attEarlierDays')} ({earlierDoses.length})
        </Text>
        <TouchableOpacity
          onPress={() => onClearEarlier(earlierDoses)}
          accessibilityRole="button"
          testID="attention-clear-earlier"
          style={styles.missedClearBtn}
        >
          <IconLabel icon="status_skipped" color={PALETTE.grey[700]} label={t(lang, 'attClearEarlier')} textStyle={styles.missedClearTxt} />
        </TouchableOpacity>
      </View>
    );
  }
  for (const day of earlier) {
    nodes.push(<DoseDayHeader key={`att-miss-day-${day.date}`} label={doseDayLabel(lang, day.date, formatDate)} count={day.items.length} />);
    for (const d of day.items) {
      nodes.push(
        <View key={`att-miss-${d.id}`} style={[styles.subPageItemCard, styles.missedCompactRow]} testID="attention-missed-compact">
          <View style={{ flex: 1, minWidth: 0 }}>
            {hasChild ? <OwnerChip owner={doseOwner(lang, d)} /> : null}
            <IconLabel
              icon={medicineFormIcon(d.form)}
              size={16}
              label={medicineTitle(d.medicineName, d.strength)}
              textStyle={styles.missedCompactTitle}
              numberOfLines={2}
            />
            <Text style={styles.doseMeta} numberOfLines={1}>
              {formatTimeWithSlot(d.scheduledTime, lang)} • {doseAmountLine(lang, d.quantity, d.form)}
            </Text>
          </View>
          <DoseActionGate id={d.id} style={styles.missedCompactActions}>
            <DoseActionButton compact icon="status_taken" label={t(lang, 'taken')} tone="secondary" onPress={() => onTakenLate(d)} />
            <DoseActionButton compact icon="status_skipped" label={t(lang, 'skip')} tone="cancel" onPress={() => onSkip(d)} />
          </DoseActionGate>
        </View>
      );
    }
  }
  return nodes;
}
