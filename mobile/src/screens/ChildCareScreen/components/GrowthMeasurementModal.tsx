import { getTodayIstDate } from '@shared/dateUtils';
import React from 'react';
import { View } from 'react-native';
import {
  CollapsibleSection,
  DialogHeader,
  FormModal,
  InfoNotice,
  LabeledInput,
  PrimaryButton,
} from '../../../components/CommonUI';
import { FieldError, FormCard, NumberStepper, QuickDateField } from '../../../components/FormKit';
import { t, type Language } from '../../../i18n/translations';
import type { GrowthForm } from '../hooks/useGrowthForm';

/** The newest saved reading that has this value, so − / + start near today's number. */
function lastValue(records: any[], key: 'weightKg' | 'heightCm', skipId: string | null): number | undefined {
  const withValue = records.filter((r) => r?.id !== skipId && r?.[key] != null && Number.isFinite(Number(r[key])));
  if (!withValue.length) return undefined;
  const newest = withValue.reduce((a, b) => (String(b.recordedDate || '') > String(a.recordedDate || '') ? b : a));
  return Number(newest[key]);
}

/**
 * Add / Edit a height and weight reading: the day in one tap, then − / + that start from the
 * child's last reading. The save's check message is shown under the value it is about.
 */
export function GrowthMeasurementModal({
  lang,
  form,
  growthData,
}: {
  lang: Language;
  form: GrowthForm;
  /** The child's readings (records), for where − / + start */
  growthData?: any;
}) {
  const {
    growthOpen,
    setGrowthOpen,
    gDate,
    setGDate,
    gWeight,
    setGWeight,
    gHeight,
    setGHeight,
    gNotes,
    setGNotes,
    saveGrowth,
    gError,
    setGError,
    editingGrowthId,
    childDob,
  } = form;
  const records: any[] = growthData?.records || [];
  const lastW = lastValue(records, 'weightKg', editingGrowthId);
  const lastH = lastValue(records, 'heightCm', editingGrowthId);

  // gError is the translated message of the check that refused the save: show it at its field
  const isErr = (...codes: Parameters<typeof t>[1][]) => codes.some((c) => gError === t(lang, c));
  const dateErr = isErr('inputDateInvalid', 'inputDateInFuture', 'inputDateBeforeBirth') ? gError : '';
  const weightErr = isErr('inputGrowthWeight') ? gError : '';
  const heightErr = isErr('inputGrowthHeight') ? gError : '';
  const otherErr = gError && !dateErr && !weightErr && !heightErr ? gError : '';

  const close = () => {
    setGError('');
    setGrowthOpen(false);
  };

  return (
    <FormModal
      visible={growthOpen}
      animationType="none"
      onRequestClose={close}
      header={<DialogHeader title={t(lang, editingGrowthId ? 'editMeasurement' : 'addMeasurement')} subtitle={t(lang, 'growthShortSub')} />}
      footer={
        <View>
          {/* Next to Save, so a refused save is never silent while the form is scrolled */}
          {otherErr ? <InfoNotice text={otherErr} tone="error" /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={close} style={{ flex: 1 }} />
            <PrimaryButton label={t(lang, 'save')} onPress={saveGrowth} style={{ flex: 1 }} />
          </View>
        </View>
      }
    >
      <FormCard step={1} title={t(lang, 'growthCardWhen')} subtitle={t(lang, 'growthCardWhenHintLine')}>
        <QuickDateField
          lang={lang}
          testID="growth-date"
          label={t(lang, 'date')}
          value={gDate}
          presets={['today', 'yesterday']}
          minDate={childDob || undefined}
          maxDate={getTodayIstDate()}
          error={dateErr}
          onChange={(v) => {
            setGDate(v);
            setGError('');
          }}
        />
      </FormCard>

      <FormCard step={2} title={t(lang, 'growthCardValues')} subtitle={t(lang, 'growthCardValuesHintLine')}>
        <NumberStepper
          testID="growth-weight"
          title={t(lang, 'weightKgLabel')}
          subtitle={lastW != null ? t(lang, 'growthLastValue').replace('{v}', `${lastW} kg`) : undefined}
          value={gWeight}
          step={0.1}
          min={0.3}
          // No reading yet: start near a newborn's weight, not at the lowest allowed
          startFrom={lastW ?? 3.3}
          minusLabel={t(lang, 'qtyLess')}
          plusLabel={t(lang, 'qtyMore')}
          onChange={(v) => {
            setGWeight(v);
            setGError('');
          }}
        />
        <FieldError text={weightErr} />
        <NumberStepper
          testID="growth-height"
          title={t(lang, 'heightCmLabel')}
          subtitle={lastH != null ? t(lang, 'growthLastValue').replace('{v}', `${lastH} cm`) : undefined}
          value={gHeight}
          step={0.5}
          min={20}
          startFrom={lastH ?? 50}
          minusLabel={t(lang, 'qtyLess')}
          plusLabel={t(lang, 'qtyMore')}
          onChange={(v) => {
            setGHeight(v);
            setGError('');
          }}
        />
        <FieldError text={heightErr} />
      </FormCard>

      <CollapsibleSection
        title={t(lang, 'additionalNotesTitle')}
        badgeText={gNotes.trim() ? `1 ${t(lang, 'filledSuffix')}` : undefined}
      >
        <LabeledInput label={t(lang, 'notes')} value={gNotes} onChangeText={setGNotes} multiline />
      </CollapsibleSection>
    </FormModal>
  );
}
