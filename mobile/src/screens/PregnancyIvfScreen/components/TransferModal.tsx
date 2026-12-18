import React from 'react';
import { View } from 'react-native';
import { CollapsibleSection, DialogHeader, FormModal, LabeledInput, PrimaryButton, SelectDropdown } from '../../../components/CommonUI';
import { DatePickerField } from '../../../components/DateTimePickers';
import { t, type Language } from '../../../i18n/translations';
import type { IvfForm } from '../hooks/useIvfForm';

export function TransferModal({
  lang,
  ivf,
  latestTransferCycle,
}: {
  lang: Language;
  ivf: IvfForm;
  latestTransferCycle: any;
}) {
  const {
    transferModalOpen,
    setTransferModalOpen,
    saveIvfCycle,
    editingIvfId,
    transferType,
    setTransferType,
    embryoAge,
    setEmbryoAge,
    transferDate,
    setTransferDate,
    eggRetrievalDate,
    ivfStart,
    betaHcgDate,
    setBetaHcgDate,
    transferDetails,
    setTransferDetails,
    betaHcgResult,
    setBetaHcgResult,
  } = ivf;
  return (
    <FormModal
      visible={transferModalOpen}
      onRequestClose={() => setTransferModalOpen(false)}
      header={<DialogHeader title={t(lang, 'sub_transfer')} subtitle={t(lang, 'transferSub')} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setTransferModalOpen(false)} style={{ flex: 1 }} />
          <PrimaryButton label={t(lang, 'save')} onPress={() => saveIvfCycle(editingIvfId ?? latestTransferCycle?.id ?? null)} style={{ flex: 1 }} />
        </View>
      }
    >
      <SelectDropdown
        label={t(lang, 'transferTypeLabel')}
        value={transferType}
        options={[
          { value: 'fresh', label: t(lang, 'freshTransfer') },
          { value: 'frozen', label: t(lang, 'frozenTransfer') },
        ]}
        onChange={(v) => setTransferType(v as 'fresh' | 'frozen')}
      />
      <SelectDropdown
        label={t(lang, 'embryoAgeLabel')}
        value={embryoAge}
        options={[
          { value: 'day3', label: t(lang, 'day3Embryo') },
          { value: 'day5', label: t(lang, 'day5Embryo') },
        ]}
        onChange={(v) => setEmbryoAge(v as 'day3' | 'day5')}
      />
      <DatePickerField label={t(lang, 'embryoTransferDate')} value={transferDate} initialFocusDate={eggRetrievalDate || ivfStart} onChange={setTransferDate} optional />
      <DatePickerField label={`${t(lang, 'betaHcgReminder')} (${t(lang, 'date')})`} value={betaHcgDate} initialFocusDate={transferDate || ivfStart} minDate={transferDate || undefined} onChange={setBetaHcgDate} optional />

      <CollapsibleSection
        title={t(lang, 'advTransferTitle')}
        subtitle={t(lang, 'advTransferSub')}
        badgeText={`${[transferDetails, betaHcgResult].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
      >
        <LabeledInput label={t(lang, 'embryoTransferDetails')} value={transferDetails} onChangeText={setTransferDetails} voice />
        <LabeledInput label={t(lang, 'betaHcgResult')} value={betaHcgResult} onChangeText={setBetaHcgResult} voice />
      </CollapsibleSection>
    </FormModal>
  );
}
