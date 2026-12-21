import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import {
  Card,
  EmptyState,
  ILLUSTRATIONS,
  InfoNotice,
  PillBadge,
  SubPageHeader,
} from '../../../components/CommonUI';
import { t, translateFoodInstruction, translateRouteOfAdmin, translateStatusLabel, type Language } from '../../../i18n/translations';
import { TimeOfDayHeader } from '../../../components/DoseActionModals';
import { COLORS, PALETTE } from '../../../theme';
import { actionableDosesFirst, groupDosesByTimeOfDay } from '../../../utils/listOrder';
import { MEDICINE_FORMS } from '../utils';
import { translateDoseQuantityText } from '../doseUnits';
import { styles } from '../styles';

export function TodayDosesSubPage({
  lang,
  todayDoses,
  safetyMsg,
  formatTime,
  onBack,
  onAddMedicine,
  handleDoseAction,
  setLateTakenTarget,
  setSnoozeTarget,
  setSkipTarget,
  setMissedTarget,
}: {
  lang: Language;
  todayDoses: any[];
  safetyMsg: string | null;
  formatTime: (hhmm: string) => string;
  onBack: () => void;
  onAddMedicine: () => void;
  handleDoseAction: (dose: any, action: 'taken' | 'snooze' | 'skip' | 'missed') => Promise<void>;
  setLateTakenTarget: (dose: any) => void;
  setSnoozeTarget: (dose: any) => void;
  setSkipTarget: (dose: any) => void;
  setMissedTarget: (dose: any) => void;
}) {
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: t(lang, 'tab_medicines'), onPress: onBack },
          { label: t(lang, 'bcToday') },
        ]}
        subtitle={t(lang, 'todayDosesSub')}
        fullWidthAction={{
          label: `+ ${t(lang, 'addMedicineBtn')}`,
          onPress: onAddMedicine,
        }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {safetyMsg ? <InfoNotice text={safetyMsg} tone="warning" /> : null}
        {todayDoses.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.medicine} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          groupDosesByTimeOfDay(actionableDosesFirst(todayDoses)).map((grp) => (
            <React.Fragment key={grp.slot}>
              <TimeOfDayHeader slot={grp.slot} lang={lang} count={grp.items.length} />
              {grp.items.map((d) => (
                <View key={d.id} style={styles.subPageItemCard}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.bold, { flex: 1 }]}>{d.medicineName}</Text>
                    <PillBadge
                      label={translateStatusLabel(lang, d.status)}
                      tone={d.status === 'taken' ? 'success' : d.status === 'missed' ? 'danger' : 'teal'}
                    />
                  </View>
                  <Text style={styles.meta}>
                    {translateDoseQuantityText(lang, d.quantity)} (
                    {(MEDICINE_FORMS as readonly string[]).includes(d.form)
                      ? t(lang, `medForm_${d.form}` as any)
                      : d.form}
                    )
                    {d.routeOfAdministration ? ` • ${translateRouteOfAdmin(lang, d.routeOfAdministration)}` : ''} • {formatTime(d.scheduledTime)} •{' '}
                    {translateFoodInstruction(lang, d.foodInstruction, d.foodInstructionLabel)}
                  </Text>
                  {d.forMemberName ? <Text style={styles.meta}>{d.forMemberName}</Text> : null}
                  {d.notes ? <Text style={styles.meta}>{d.notes}</Text> : null}
                  {d.status !== 'taken' ? (
                  <View style={styles.actRow}>
                    {d.status !== 'taken' ? (
                      <TouchableOpacity
                        onPress={() => {
                          if (d.status === 'skipped' || d.status === 'missed') {
                            setLateTakenTarget(d);
                          } else {
                            void handleDoseAction(d, 'taken');
                          }
                        }}
                        accessibilityRole="button"
                        style={[styles.actBtn, { backgroundColor: COLORS.deepTeal }]}
                      >
                        <Text style={[styles.actTxt, { color: '#FFFFFF' }]}>✓ {t(lang, 'taken')}</Text>
                      </TouchableOpacity>
                    ) : null}
                    {(d.status === 'pending' || d.status === 'snoozed') && d.status !== 'snoozed' ? (
                      <TouchableOpacity
                        onPress={() => setSnoozeTarget(d)}
                        accessibilityRole="button"
                        style={[styles.actBtn, { backgroundColor: PALETTE.warning.lighter }]}
                      >
                        <Text style={[styles.actTxt, { color: PALETTE.warning.darker }]}>{t(lang, 'snooze')}</Text>
                      </TouchableOpacity>
                    ) : null}
                    {(d.status === 'pending' || d.status === 'snoozed') && d.status !== 'skipped' ? (
                      <TouchableOpacity
                        onPress={() => setSkipTarget(d)}
                        accessibilityRole="button"
                        style={[styles.actBtn, { backgroundColor: PALETTE.grey[200] }]}
                      >
                        <Text style={[styles.actTxt, { color: PALETTE.grey[700] }]}>{t(lang, 'skip')}</Text>
                      </TouchableOpacity>
                    ) : null}
                    {(d.status === 'pending' || d.status === 'snoozed') && d.status !== 'missed' ? (
                      <TouchableOpacity
                        onPress={() => setMissedTarget(d)}
                        accessibilityRole="button"
                        style={[styles.actBtn, { backgroundColor: PALETTE.error.lighter }]}
                      >
                        <Text style={[styles.actTxt, { color: PALETTE.error.darker }]}>{t(lang, 'missed')}</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  ) : null}
                </View>
              ))}
            </React.Fragment>
          ))
        )}
        {todayDoses.some((d) => d.status === 'missed' || d.status === 'skipped') ? (
          <InfoNotice text={t(lang, 'neverDoubleDose')} tone="warning" />
        ) : null}
      </ScrollView>
    </View>
  );
}
