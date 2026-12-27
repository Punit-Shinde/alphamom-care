import React from 'react';
import { Text, View } from 'react-native';
import { getTodayIstDate } from '@shared/dateUtils';
import { InfoNotice, LabeledInput, SegmentedTabs } from '../../../components/CommonUI';
import { DatePickerField } from '../../../components/DateTimePickers';
import { t, type Language } from '../../../i18n/translations';
import { StartPregnancyFields } from '../../PregnancyIvfScreen/components/ActivatePregnancyModal';
import type { Onboarding } from '../hooks/useOnboarding';
import { styles } from '../styles';
import { CYCLE_PRESETS, METHOD_KEYS } from '../utils';
import { MethodPicker } from './StagePicker';

/** Step 2: the quick setup for the chosen stage. */
export function SetupStep({ lang, ob }: { lang: Language; ob: Onboarding }) {
  const stage = ob.stage ?? 'period';
  const showPeriod = stage === 'period' || (stage === 'trying' && ob.method === 'natural');
  return (
    <View>
      {stage === 'trying' || stage === 'pregnancy' ? (
        <MethodPicker lang={lang} stage={stage} method={ob.method} onChange={ob.setMethod} />
      ) : null}

      {showPeriod ? <PeriodSetup lang={lang} ob={ob} /> : null}

      {stage === 'trying' && ob.method !== 'natural' ? (
        <InfoNotice text={t(lang, 'onbTreatmentNote').replace('{method}', t(lang, METHOD_KEYS[ob.method]))} tone="info" />
      ) : null}

      {stage === 'pregnancy' ? (
        <View style={styles.setupPanel}>
          <View style={styles.setupHeader}>
            <Text style={styles.cardTitle}>{t(lang, 'onbPregTitle')}</Text>
            <Text style={styles.cardSub}>{t(lang, 'onbPregSub')}</Text>
          </View>
          {ob.pregSaved ? (
            <InfoNotice text={t(lang, 'onbPregSaved')} tone="success" />
          ) : (
            <StartPregnancyFields lang={lang} logs={ob.preg} />
          )}
        </View>
      ) : null}
    </View>
  );
}

function PeriodSetup({ lang, ob }: { lang: Language; ob: Onboarding }) {
  const today = getTodayIstDate();
  return (
    <View style={styles.setupPanel}>
      <View style={styles.setupHeader}>
        <Text style={styles.cardTitle}>{t(lang, 'onbPeriodTitle')}</Text>
        <Text style={styles.cardSub}>{t(lang, 'onbPeriodSub')}</Text>
      </View>
      {ob.savedCycleId ? <InfoNotice text={t(lang, 'onbPeriodSaved')} tone="success" /> : null}
      <DatePickerField label={t(lang, 'onbLastPeriodStart')} value={ob.periodStart} onChange={ob.setPeriodStart} maxDate={today} />
      <DatePickerField
        label={t(lang, 'onbLastPeriodEnd')}
        value={ob.periodEnd}
        onChange={ob.setPeriodEnd}
        minDate={ob.periodStart || undefined}
        initialFocusDate={ob.periodStart || undefined}
        maxDate={today}
        optional
      />
      <Text style={styles.fieldLabel}>{t(lang, 'onbCycleLength')}</Text>
      <SegmentedTabs
        value={ob.cycleChoice}
        onChange={(v) => ob.setCycleChoice(v as '28' | '32' | 'custom')}
        options={[
          ...CYCLE_PRESETS.map((n) => ({ value: String(n), label: t(lang, 'onbCycleDays').replace('{n}', String(n)) })),
          { value: 'custom', label: t(lang, 'onbCycleCustom') },
        ]}
        style={{ marginBottom: 12 }}
      />
      {ob.cycleChoice === 'custom' ? (
        <LabeledInput
          label={t(lang, 'onbCycleCustomLabel')}
          value={ob.customCycle}
          onChangeText={ob.setCustomCycle}
          keyboardType="number-pad"
          maxLength={2}
          placeholder="30"
        />
      ) : null}
    </View>
  );
}
