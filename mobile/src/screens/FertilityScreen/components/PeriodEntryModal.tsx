import { getTodayIstDate } from '@shared/dateUtils';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import {
  DialogHeader,
  FormModal,
  InfoNotice,
  PrimaryButton,
} from '../../../components/CommonUI';
import { DatePickerField } from '../../../components/DateTimePickers';
import { PeriodMarkingsFields } from '../../../components/PeriodMarkingsFields';
import { t, type Language } from '../../../i18n/translations';
import { styles } from '../styles';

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
      <DatePickerField
        label={t(lang, 'periodStartDateReq')}
        maxDate={getTodayIstDate()}
        value={periodStart}
        error={modalFieldErrors.periodStart}
        onChange={(val) => {
          setPeriodStart(val);
          setModalFieldErrors((p) => ({ ...p, periodStart: '' }));
          if (periodEnd && val && periodEnd < val) {
            setPeriodEnd('');
          }
        }}
      />
      <DatePickerField
        label={t(lang, 'periodEndDateOpt')}
        value={periodEnd}
        initialFocusDate={periodStart}
        minDate={periodStart || undefined}
        maxDate={getTodayIstDate()}
        error={modalFieldErrors.periodEnd}
        onChange={(val) => {
          setPeriodEnd(val);
          setModalFieldErrors((p) => ({ ...p, periodEnd: '' }));
        }}
        optional
      />
      <PeriodMarkingsFields
        lang={lang}
        flowIntensity={periodFlow}
        setFlowIntensity={setPeriodFlow}
        symptoms={periodSymptoms}
        setSymptoms={setPeriodSymptoms}
        notes={periodNotes}
        setNotes={setPeriodNotes}
      />
    </FormModal>
  );
}
