import { addDays, getTodayIstDate } from '@shared/dateUtils';
import { INPUT_LIMITS } from '@shared/inputRules';
import React from 'react';
import { Text, View } from 'react-native';
import { DialogHeader, FormModal, InfoNotice, PrimaryButton } from '../../../components/CommonUI';
import { DatePickerField } from '../../../components/DateTimePickers';
import { FieldError, FormCard, IconChip, IconTile, NumberStepper, QuickDateField, formStyles as fs } from '../../../components/FormKit';
import { t, type Language } from '../../../i18n/translations';
import type { AppIconName } from '../../../utils/appIcons';
import type { PregnancyLogs } from '../hooks/usePregnancyLogs';
import { splitError } from './pregForm/fieldError';

type StartMode = 'lmp' | 'week' | 'edd' | 'transfer';
const MODES: { value: StartMode; key: 'pregStartByLmp' | 'pregStartByWeek' | 'pregStartByTransfer' | 'pregStartByEdd'; icon: AppIconName }[] = [
  { value: 'lmp', key: 'pregStartByLmp', icon: 'period' },
  { value: 'week', key: 'pregStartByWeek', icon: 'pregnancy' },
  { value: 'transfer', key: 'pregStartByTransfer', icon: 'embryo' },
  { value: 'edd', key: 'pregStartByEdd', icon: 'date_end' },
];

/** The start form's refused save, next to the field it is about (or at the top). */
function startErrors(lang: Language, logs: PregnancyLogs) {
  return splitError(lang, logs.pregFormError, {
    pregWeekRange: 'week',
    pregDayRange: 'day',
    pregTransferDateRequired: 'transfer',
    inputLmpRange: 'lmp',
    inputEddRange: 'edd',
    // "Pick the date first" is about the date of the chosen way
    pregDateRequired: logs.pregStartMode === 'edd' ? 'edd' : 'lmp',
  });
}

/**
 * How she wants to date the pregnancy (four tiles), then that way's dates or numbers and the
 * start date. In numbered cards inside the dialog; plain inside the onboarding and empty-state cards.
 */
export function StartPregnancyFields({ lang, logs, cards = false }: { lang: Language; logs: PregnancyLogs; cards?: boolean }) {
  const {
    pregStartMode,
    setPregStartMode,
    pregLmp,
    setPregLmp,
    pregStart,
    setPregStart,
    pregWeek,
    setPregWeek,
    pregDay,
    setPregDay,
    pregEdd,
    setPregEdd,
    pregTransferDate,
    setPregTransferDate,
    pregEmbryoAge,
    setPregEmbryoAge,
  } = logs;
  const today = getTodayIstDate();
  // Same limits the save checks: LMP within the last 42 weeks, due date today to 280 days ahead
  const minLmp = addDays(today, -INPUT_LIMITS.pregnancy.maxLmpDaysAgo);
  const maxEdd = addDays(today, INPUT_LIMITS.pregnancy.maxEddDaysAhead);
  const err = startErrors(lang, logs);
  const invalidText = t(lang, 'dateTypedInvalid');

  const how = (
    <>
      {cards ? null : <Text style={fs.label}>{t(lang, 'pfHowStart')}</Text>}
      {/* Two tiles a row, so the longer labels are not cut */}
      <View style={[fs.wrap, { rowGap: 8 }]}>
        {MODES.map((m) => (
          <View key={m.value} style={{ width: '48%', flexDirection: 'row' }}>
            <IconTile
              testID={`preg-start-${m.value}`}
              icon={m.icon}
              label={t(lang, m.key)}
              on={pregStartMode === m.value}
              onPress={() => setPregStartMode(m.value)}
            />
          </View>
        ))}
      </View>
    </>
  );

  const dates = (
    <>
      {pregStartMode === 'lmp' ? (
        <DatePickerField
          typeable
          invalidText={invalidText}
          label={t(lang, 'lmpDate')}
          value={pregLmp}
          onChange={setPregLmp}
          minDate={minLmp}
          maxDate={today}
          error={err.of('lmp')}
        />
      ) : pregStartMode === 'week' ? (
        <>
          {/* Completed weeks and days, as on a scan report (11w5d); typed values are checked on save */}
          <NumberStepper
            testID="preg-week"
            title={t(lang, 'currentWeekLabel')}
            value={pregWeek}
            step={1}
            min={0}
            max={42}
            onChange={setPregWeek}
            minusLabel={t(lang, 'qtyLess')}
            plusLabel={t(lang, 'qtyMore')}
          />
          <FieldError text={err.of('week')} />
          <NumberStepper
            testID="preg-day"
            title={t(lang, 'currentDayLabel')}
            value={pregDay}
            step={1}
            min={0}
            max={6}
            onChange={setPregDay}
            minusLabel={t(lang, 'qtyLess')}
            plusLabel={t(lang, 'qtyMore')}
          />
          <FieldError text={err.of('day')} />
        </>
      ) : pregStartMode === 'edd' ? (
        <DatePickerField
          typeable
          invalidText={invalidText}
          label={t(lang, 'eddLabel')}
          value={pregEdd}
          onChange={setPregEdd}
          minDate={today}
          maxDate={maxEdd}
          error={err.of('edd')}
        />
      ) : (
        <>
          <DatePickerField
            typeable
            invalidText={invalidText}
            label={t(lang, 'embryoTransferDate')}
            value={pregTransferDate}
            onChange={setPregTransferDate}
            maxDate={today}
            error={err.of('transfer')}
          />
          <Text style={fs.label}>{t(lang, 'embryoAgeLabel')}</Text>
          <View style={fs.wrap}>
            {(['day3', 'day5'] as const).map((age) => (
              <IconChip
                key={age}
                testID={`preg-embryo-age-${age}`}
                icon="embryo"
                label={t(lang, age === 'day3' ? 'day3Embryo' : 'day5Embryo')}
                on={pregEmbryoAge === age}
                onPress={() => setPregEmbryoAge(age)}
              />
            ))}
          </View>
        </>
      )}
      <QuickDateField
        testID="preg-start-date"
        lang={lang}
        label={t(lang, 'pregConfirmStartDate')}
        value={pregStart}
        onChange={setPregStart}
        minDate={pregStartMode === 'lmp' ? pregLmp || undefined : pregStartMode === 'transfer' ? pregTransferDate || undefined : undefined}
        maxDate={today}
      />
    </>
  );

  return (
    <View>
      {err.top ? <InfoNotice text={err.top} tone="error" /> : null}
      {cards ? (
        <>
          <FormCard step={1} title={t(lang, 'pfHowStart')} subtitle={t(lang, 'pfHowStartHintLine')}>
            {how}
          </FormCard>
          <FormCard step={2} title={t(lang, 'pfYourDates')} subtitle={t(lang, 'pfYourDatesHintLine')}>
            {dates}
          </FormCard>
        </>
      ) : (
        <>
          {how}
          {dates}
        </>
      )}
    </View>
  );
}

export function ActivatePregnancyModal({ lang, logs }: { lang: Language; logs: PregnancyLogs }) {
  const { activateModalOpen, setActivateModalOpen, activatePregnancyMode, editingPregId } = logs;
  const marked = startErrors(lang, logs).marked;
  return (
    <FormModal
      visible={activateModalOpen}
      onRequestClose={() => setActivateModalOpen(false)}
      header={
        editingPregId ? (
          <DialogHeader title={t(lang, 'editPregnancyTitle')} subtitle={t(lang, 'editPregnancySub')} />
        ) : (
          <DialogHeader title={t(lang, 'startNewPregnancy')} subtitle={t(lang, 'activatePregSub')} />
        )
      }
      footer={
        <View>
          {marked ? <InfoNotice text={t(lang, 'medFixMarkedFields')} tone="error" /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setActivateModalOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton
              label={editingPregId ? t(lang, 'save') : t(lang, 'activatePregnancyMode')}
              onPress={activatePregnancyMode}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      }
    >
      <StartPregnancyFields lang={lang} logs={logs} cards />
    </FormModal>
  );
}
