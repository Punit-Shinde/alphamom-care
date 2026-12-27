import { useFields } from '../../../stores/useFields';
import { addDays, diffDays, getTodayIstDate } from '@shared/dateUtils';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import {
  DialogHeader,
  FormModal,
  InfoNotice,
  PrimaryButton,
} from '../../../components/CommonUI';
import { DatePickerField } from '../../../components/DateTimePickers';
import { FieldError, FormCard, IconChip, QuickDateField, formStyles as fs } from '../../../components/FormKit';
import { PeriodMarkingsFields } from '../../../components/PeriodMarkingsFields';
import { t, type Language } from '../../../i18n/translations';
import { styles } from '../styles';

/** Usual period lengths, offered as one tap: each sets the end date from the start. */
const LENGTHS = [3, 4, 5, 6, 7];

/**
 * Log / Edit a period: when it started (Today / Yesterday / pick), how many days it lasted (one
 * tap sets the end date; "Still going" leaves it open), then flow and symptoms. No future dates.
 */
export function PeriodEntryModal({
  lang,
  periodModalOpen,
  setPeriodModalOpen,
  editingCycleId,
  setDeleteTargetId,
  periodStart,
  setPeriodStart,
  periodEnd,
  setPeriodEnd,
  periodFlow,
  setPeriodFlow,
  periodSymptoms,
  setPeriodSymptoms,
  periodNotes,
  setPeriodNotes,
  modalError,
  modalFieldErrors,
  setModalFieldErrors,
  savePeriodModal,
}: {
  lang: Language;
  periodModalOpen: boolean;
  setPeriodModalOpen: (open: boolean) => void;
  editingCycleId: string | null;
  setDeleteTargetId: (id: string | null) => void;
  periodStart: string;
  setPeriodStart: (val: string) => void;
  periodEnd: string;
  setPeriodEnd: (val: string) => void;
  periodFlow: string;
  setPeriodFlow: (val: string) => void;
  periodSymptoms: string[];
  setPeriodSymptoms: (val: string[]) => void;
  periodNotes: string;
  setPeriodNotes: (val: string) => void;
  modalError: string;
  modalFieldErrors: Record<string, string>;
  setModalFieldErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  savePeriodModal: () => void;
}) {
  const today = getTodayIstDate();
  const [{ pickingEnd }, { pickingEnd: setPickingEnd }] = useFields(() => ({ pickingEnd: false }));
  // Reset the end-date box each time the form opens
  const [{ seenOpen }, { seenOpen: setSeenOpen }] = useFields(() => ({ seenOpen: periodModalOpen }));
  if (seenOpen !== periodModalOpen) {
    setSeenOpen(periodModalOpen);
    if (periodModalOpen) setPickingEnd(false);
  }

  const days = periodStart && periodEnd ? diffDays(periodStart, periodEnd) + 1 : 0;
  // A length whose end would be after today is not offered (no future dates)
  const lengths = periodStart ? LENGTHS.filter((n) => addDays(periodStart, n - 1) <= today) : [];
  const lengthChosen = !pickingEnd && lengths.includes(days);
  const showEndBox = pickingEnd || (Boolean(periodEnd) && !lengthChosen);

  const setEnd = (val: string) => {
    setPeriodEnd(val);
    setModalFieldErrors((p) => ({ ...p, periodEnd: '' }));
  };

  return (
    <FormModal
      visible={periodModalOpen}
      onRequestClose={() => setPeriodModalOpen(false)}
      header={
        <DialogHeader
          title={editingCycleId ? t(lang, 'updatePeriodEntry') : t(lang, 'logPeriod')}
          subtitle={t(lang, 'periodHistorySub')}
        />
      }
      footer={
        <>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton
              label={t(lang, 'cancel')}
              tone="cancel"
              onPress={() => setPeriodModalOpen(false)}
              style={{ flex: 1 }}
            />
            <PrimaryButton label={t(lang, 'save')} onPress={savePeriodModal} style={{ flex: 1 }} />
          </View>
          {editingCycleId ? (
            <TouchableOpacity
              onPress={() => {
                const target = editingCycleId;
                setPeriodModalOpen(false);
                setDeleteTargetId(target);
              }}
              style={styles.modalDeleteLink}
            >
              <Text style={styles.modalDeleteTxt}>{t(lang, 'removeMistakenEntry')}</Text>
            </TouchableOpacity>
          ) : null}
        </>
      }
    >
      {modalError ? <InfoNotice text={modalError} tone="error" /> : null}

      <FormCard step={1} title={t(lang, 'fpStartQ')} subtitle={t(lang, 'fpStartQHintLine')}>
        <QuickDateField
          lang={lang}
          testID="period-start"
          label={t(lang, 'periodStartDateReq')}
          value={periodStart}
          maxDate={today}
          error={modalFieldErrors.periodStart}
          onChange={(val) => {
            setPeriodStart(val);
            setModalFieldErrors((p) => ({ ...p, periodStart: '' }));
            if (!val || !periodEnd) return;
            // A length chosen by a chip moves with the start; an end before the start is dropped
            const moved = addDays(val, days - 1);
            if (lengthChosen && moved <= today) setPeriodEnd(moved);
            else if (periodEnd < val) setPeriodEnd('');
          }}
        />
      </FormCard>

      <FormCard step={2} title={t(lang, 'fpLengthQ')} subtitle={t(lang, 'fpLengthQHintLine')}>
        <View style={fs.wrap}>
          {lengths.map((n) => (
            <IconChip
              key={n}
              testID={`period-days-${n}`}
              icon="period"
              label={t(lang, 'fpDaysN').replace('{n}', String(n))}
              on={lengthChosen && days === n}
              onPress={() => {
                setPickingEnd(false);
                setEnd(addDays(periodStart, n - 1));
              }}
            />
          ))}
          <IconChip
            testID="period-end-ongoing"
            icon="ongoing"
            label={t(lang, 'fpStillGoing')}
            on={!periodEnd && !pickingEnd}
            onPress={() => {
              setPickingEnd(false);
              setEnd('');
            }}
          />
          <IconChip
            testID="period-end-pick"
            icon="date_end"
            label={t(lang, 'fpPickEnd')}
            on={showEndBox}
            onPress={() => setPickingEnd(true)}
          />
        </View>
        {showEndBox ? (
          <DatePickerField
            typeable
            invalidText={t(lang, 'dateTypedInvalid' as any)}
            label={t(lang, 'periodEndDateOpt')}
            value={periodEnd}
            initialFocusDate={periodEnd || periodStart}
            minDate={periodStart || undefined}
            maxDate={today}
            error={modalFieldErrors.periodEnd}
            onChange={setEnd}
            optional
          />
        ) : (
          <FieldError text={modalFieldErrors.periodEnd} />
        )}
      </FormCard>

      <FormCard step={3} title={t(lang, 'fpFlowQ')} subtitle={t(lang, 'fpFlowQHintLine')}>
        <PeriodMarkingsFields
          lang={lang}
          flowIntensity={periodFlow}
          setFlowIntensity={setPeriodFlow}
          symptoms={periodSymptoms}
          setSymptoms={setPeriodSymptoms}
          notes={periodNotes}
          setNotes={setPeriodNotes}
        />
      </FormCard>
    </FormModal>
  );
}
