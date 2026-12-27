import { RECORD_DIVIDER } from '../../../theme';
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import {
  Card,
  EmptyState,
  IconLabel,
  ILLUSTRATIONS,
  InfoNotice,
  OwnerChip,
  OwnerHeader,
  PillBadge,
  SubPageHeader,
} from '../../../components/CommonUI';
import { t, translateFoodInstruction, translateStatusLabel, type Language } from '../../../i18n/translations';
import { doseAmountLine, doseOwner, groupByOwner, medicineTitle } from '../../../utils/doseDisplay';
import { DoseActionButton, DoseActionGate, DoseActionRow, TimeOfDayHeader } from '../../../components/DoseActionModals';
import { actionableDosesFirst, groupDosesByTimeOfDay } from '../../../utils/listOrder';
import { styles } from '../styles';
import { medicineFormIcon, statusIcon } from '../../../utils/appIcons';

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
          { label: t(lang, 'todaysMedicines') },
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
            <EmptyState imageSource={ILLUSTRATIONS.medicine} title={t(lang, 'todaysMedicines')} description={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          // One section per person (Mother, then each child), then by time of day inside it
          groupByOwner(actionableDosesFirst(todayDoses), (d) => doseOwner(lang, d)).map((person, _i, people) => (
          <React.Fragment key={person.owner.key}>
          {people.length > 1 ? <OwnerHeader owner={person.owner} count={person.items.length} /> : null}
          {groupDosesByTimeOfDay(person.items).map((grp) => (
            <React.Fragment key={`${person.owner.key}-${grp.slot}`}>
              <TimeOfDayHeader slot={grp.slot} lang={lang} count={grp.items.length} />
              {grp.items.map((d) => (
                <View key={d.id} style={styles.subPageItemCard}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <IconLabel icon={medicineFormIcon(d.form)} size={18} label={medicineTitle(d.medicineName, d.strength)} textStyle={styles.bold} />
                    </View>
                    <PillBadge
                      icon={statusIcon(d.status)}
                      label={translateStatusLabel(lang, d.status)}
                      tone={d.status === 'taken' ? 'success' : d.status === 'missed' ? 'danger' : 'teal'}
                    />
                  </View>
                  {people.length > 1 || person.owner.key !== 'self' ? <OwnerChip owner={person.owner} /> : null}
                  <Text style={styles.meta}>
                    {[
                      doseAmountLine(lang, d.quantity, d.form),
                      formatTime(d.scheduledTime),
                      translateFoodInstruction(lang, d.foodInstruction, d.foodInstructionLabel),
                    ].join(' • ')}
                  </Text>
                  <View style={RECORD_DIVIDER} />
                  {d.notes ? <Text style={styles.meta}>{d.notes}</Text> : null}
                  {d.status !== 'taken' ? (
                    <DoseActionGate id={d.id}>
                      <DoseActionRow>
                        <DoseActionButton
                          icon="status_taken"
                          label={t(lang, 'taken')}
                          tone="primary"
                          onPress={() => {
                            if (d.status === 'skipped' || d.status === 'missed') setLateTakenTarget(d);
                            else void handleDoseAction(d, 'taken');
                          }}
                        />
                        {d.status === 'pending' ? (
                          <DoseActionButton icon="status_snoozed" label={t(lang, 'snooze')} tone="warning" onPress={() => setSnoozeTarget(d)} />
                        ) : null}
                        {d.status === 'pending' || d.status === 'snoozed' ? (
                          <>
                            <DoseActionButton icon="status_skipped" label={t(lang, 'skip')} tone="cancel" onPress={() => setSkipTarget(d)} />
                            <DoseActionButton icon="status_missed" label={t(lang, 'missed')} tone="danger" onPress={() => setMissedTarget(d)} />
                          </>
                        ) : null}
                      </DoseActionRow>
                    </DoseActionGate>
                  ) : null}
                </View>
              ))}
            </React.Fragment>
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
