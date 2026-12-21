import React from 'react';
import { Text } from 'react-native';
import { LabeledInput, SelectDropdown } from '../../../components/CommonUI';
import { DatePickerField } from '../../../components/DateTimePickers';
import { t, type Language } from '../../../i18n/translations';
import type { IvfForm } from '../hooks/useIvfForm';
import { styles } from '../styles';
import { testResultOptions } from '../utils';

/** Embryo transfer and Beta-hCG part of the IVF cycle form (there is no separate Transfer tab). */
export function TransferFields({ lang, ivf }: { lang: Language; ivf: IvfForm }) {
  const {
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
    <>
      <Text style={[styles.bold, { marginTop: 4, marginBottom: 8 }]}>{t(lang, 'sub_transfer')}</Text>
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
      {/* Not before the cycle start; a fresh transfer not before egg retrieval (same rule as the save) */}
      <DatePickerField
        label={t(lang, 'embryoTransferDate')}
        value={transferDate}
        initialFocusDate={eggRetrievalDate || ivfStart}
        minDate={(transferType === 'fresh' ? eggRetrievalDate || ivfStart : ivfStart) || undefined}
        onChange={setTransferDate}
        optional
      />
      <DatePickerField label={`${t(lang, 'betaHcgReminder')} (${t(lang, 'date')})`} value={betaHcgDate} initialFocusDate={transferDate || ivfStart} minDate={transferDate || undefined} onChange={setBetaHcgDate} optional />
      <SelectDropdown
        label={t(lang, 'betaHcgResult')}
        value={betaHcgResult}
        options={testResultOptions(lang, betaHcgResult)}
        onChange={setBetaHcgResult}
      />
      <Text style={[styles.muted, { marginTop: -4, marginBottom: 12 }]}>{t(lang, 'testResultPositiveHint')}</Text>
      <LabeledInput label={t(lang, 'embryoTransferDetails')} value={transferDetails} onChangeText={setTransferDetails} voice />
    </>
  );
}
