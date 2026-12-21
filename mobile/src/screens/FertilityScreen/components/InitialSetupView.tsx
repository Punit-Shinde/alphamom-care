import { getTodayIstDate } from '@shared/dateUtils';
import React from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  Card,
  ILLUSTRATIONS,
  InfoNotice,
  PillBadge,
  PrimaryButton,
  SectionTitle,
  SelectDropdown,
} from '../../../components/CommonUI';
import { DatePickerField } from '../../../components/DateTimePickers';
import { CycleLengthSelector } from '../../../components/PeriodMarkingsFields';
import { t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import { styles } from '../styles';
import type { DraftCycle } from '../utils';

export function InitialSetupView({
  lang,
  draftCycles,
  draftErrors,
  setDraftErrors,
  irregular,
  setIrregular,
  preferredCycleLen,
  setPreferredCycleLen,
  savingSetup,
  updateDraftCycle,
  addDraftCycleRow,
  removeDraftCycleRow,
  saveInitialCycles,
}: {
  lang: Language;
  draftCycles: DraftCycle[];
  draftErrors: Record<string, string>;
  setDraftErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  irregular: boolean;
  setIrregular: (value: boolean) => void;
  preferredCycleLen: number;
  setPreferredCycleLen: (days: number) => void;
  savingSetup: boolean;
  updateDraftCycle: (index: number, field: keyof DraftCycle, val: string) => void;
  addDraftCycleRow: () => void;
  removeDraftCycleRow: (index: number) => void;
  saveInitialCycles: () => void;
}) {
  return (
    <>
      <Card style={styles.heroCard}>
        <View style={styles.heroRow}>
          <Image source={ILLUSTRATIONS.period} style={styles.heroIllus} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>{t(lang, 'trackYourCycle')}</Text>
            <Text style={styles.muted} numberOfLines={1}>
              {t(lang, 'fertilityWindowSub')}
            </Text>
          </View>
        </View>
      </Card>

      <Card>
        <SectionTitle
          title={t(lang, 'logLast5Cycles')}
          subtitle={t(lang, 'selectStartEndDates')}
        />
        <InfoNotice text={t(lang, 'logRecentPeriodsSub')} tone="info" />

        {draftCycles.map((cycle, index) => (
          <View key={index} style={styles.draftCycleBox}>
            <View style={styles.rowBetween}>
              <PillBadge
                label={index === 0 ? t(lang, 'cycle1Latest') : `${t(lang, 'prevCyclePrefix')} ${index + 1}`}
                tone="teal"
              />
              {draftCycles.length > 1 ? (
                <TouchableOpacity onPress={() => removeDraftCycleRow(index)} style={styles.removeBtn}>
                  <Ionicons name="trash-outline" size={16} color={COLORS.danger} />
                  <Text style={styles.removeBtnTxt}>{t(lang, 'removeLabel')}</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            <View style={{ marginTop: 10 }}>
              <DatePickerField
                label={t(lang, 'periodStartDateReq')}
                maxDate={getTodayIstDate()}
                value={cycle.startDate}
                error={draftErrors[`c_${index}_start`]}
                onChange={(val) => {
                  updateDraftCycle(index, 'startDate', val);
                  setDraftErrors((p) => ({ ...p, [`c_${index}_start`]: '', [`c_${index}_end`]: '' }));
                }}
              />
              <DatePickerField
                label={t(lang, 'periodEndDateOpt')}
                value={cycle.endDate}
                initialFocusDate={cycle.startDate}
                minDate={cycle.startDate || undefined}
                maxDate={getTodayIstDate()}
                error={draftErrors[`c_${index}_end`]}
                onChange={(val) => {
                  updateDraftCycle(index, 'endDate', val);
                  setDraftErrors((p) => ({ ...p, [`c_${index}_end`]: '' }));
                }}
                optional
              />
            </View>
          </View>
        ))}

        {draftCycles.length < 5 ? (
          <PrimaryButton
            label={`${t(lang, 'addPrevCycleBtn')} (${draftCycles.length}/5)`}
            tone="outline"
            onPress={addDraftCycleRow}
            style={{ marginBottom: 14 }}
          />
        ) : null}

        <InfoNotice
          text={t(lang, 'after2CyclesNote')}
          tone="info"
        />
        <CycleLengthSelector
          lang={lang}
          value={preferredCycleLen}
          onChange={setPreferredCycleLen}
        />
        <SelectDropdown
          label={t(lang, 'irregularPeriod')}
          value={irregular ? 'irregular' : 'regular'}
          options={[
            { value: 'regular', label: t(lang, 'regularCycles') },
            { value: 'irregular', label: t(lang, 'irregularCyclesLabel') },
          ]}
          onChange={(val) => setIrregular(val === 'irregular')}
        />

        <PrimaryButton
          label={savingSetup ? t(lang, 'loading') : t(lang, 'saveCyclesBtn')}
          onPress={saveInitialCycles}
          disabled={savingSetup}
        />
      </Card>
    </>
  );
}
