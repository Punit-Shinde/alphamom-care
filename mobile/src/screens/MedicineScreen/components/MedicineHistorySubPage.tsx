import React from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import type { Status } from '../../../stores/resource';
import { Card, EmptyState, IconLabel, ILLUSTRATIONS, OwnerChip, PillBadge, SubPageHeader } from '../../../components/CommonUI';
import { doseOwner, medicineTitle } from '../../../utils/doseDisplay';
import {
  t,
  translateFoodInstruction,
  translateRouteOfAdmin,
  translateStatusLabel,
  type Language,
} from '../../../i18n/translations';
import { COLORS, PALETTE } from '../../../theme';
import { styles } from '../styles';
import { translateDoseQuantityText } from '../doseUnits';
import { medicineFormIcon, statusIcon } from '../../../utils/appIcons';

export function MedicineHistorySubPage({
  lang,
  history,
  total,
  onLoadMore,
  loadStatus = 'idle',
  formatDate,
  formatTime,
  onBack,
}: {
  lang: Language;
  history: any[];
  /** All history rows; the list shows the newest first, a page at a time */
  total?: number;
  onLoadMore?: () => void;
  /** State of the "show more" request: its spinner and retry sit here, at the end of the list */
  loadStatus?: Status;
  formatDate: (iso: string) => string;
  formatTime: (hhmm: string) => string;
  onBack: () => void;
}) {
  // With a child's medicine in the list, every row says whose it is
  const historyHasChild = history.some((h) => doseOwner(lang, h).key !== 'self');
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: t(lang, 'tab_medicines'), onPress: onBack },
          { label: t(lang, 'bcHistory') },
        ]}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {history.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.medHistory} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          history.map((h) => (
            <View key={h.id} style={styles.subPageItemCard}>
              {historyHasChild ? <OwnerChip owner={doseOwner(lang, h)} /> : null}
              <View style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <IconLabel
                    icon={medicineFormIcon(h.form)}
                    size={18}
                    label={`${medicineTitle(h.medicineName, h.strength)} • ${translateDoseQuantityText(lang, h.quantity)}`}
                    textStyle={styles.bold}
                  />
                </View>
                <PillBadge
                  icon={statusIcon(h.status)}
                  label={translateStatusLabel(lang, h.status)}
                  tone={h.status === 'taken' ? 'success' : h.status === 'missed' ? 'danger' : 'warning'}
                />
              </View>
              <Text style={styles.meta}>
                {formatDate(h.scheduledDate)} {formatTime(h.scheduledTime)}
                {h.routeOfAdministration ? ` • ${translateRouteOfAdmin(lang, h.routeOfAdministration)}` : ''} •{' '}
                {translateFoodInstruction(lang, h.foodInstruction, h.foodInstructionLabel)}
              </Text>
              {h.notes ? (
                <Text style={styles.meta}>
                  {t(lang, 'statusReasonLabel')}: {h.notes}
                </Text>
              ) : null}
            </View>
          ))
        )}
        {total !== undefined && total > history.length ? (
          <View style={{ alignItems: 'center', paddingVertical: 12, gap: 8 }}>
            <Text style={styles.meta}>
              {t(lang, 'historyShowingOf').replace('{n}', String(history.length)).replace('{total}', String(total))}
            </Text>
            {loadStatus === 'error' ? <Text style={[styles.meta, { color: PALETTE.error.dark }]}>{t(lang, 'actionFailed')}</Text> : null}
            {loadStatus === 'loading' || loadStatus === 'refreshing' ? (
              <ActivityIndicator accessibilityLabel={t(lang, 'loading')} style={{ paddingVertical: 8 }} />
            ) : onLoadMore ? (
              <TouchableOpacity onPress={onLoadMore} accessibilityRole="button" style={{ paddingVertical: 8, paddingHorizontal: 16 }}>
                <Text style={[styles.bold, { color: COLORS.deepTeal }]}>{t(lang, loadStatus === 'error' ? 'retry' : 'historyShowMore')}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}
