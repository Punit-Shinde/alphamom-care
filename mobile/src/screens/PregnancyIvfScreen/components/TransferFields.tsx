import React from 'react';
import { Text, View } from 'react-native';
import { IconChip, QuickDateField, formStyles as fs } from '../../../components/FormKit';
import { t, type Language } from '../../../i18n/translations';
import type { IvfForm } from '../hooks/useIvfForm';

/**
 * Embryo transfer part of the IVF cycle form (there is no separate Transfer tab): type and
 * embryo age in one tap, the transfer and Beta-hCG dates. An old record with no type or age
 * ('none') shows no chip chosen and keeps it until one is tapped.
 */
export function TransferFields({ lang, ivf, transferError }: { lang: Language; ivf: IvfForm; transferError?: string }) {
  const { transferType, setTransferType, embryoAge, setEmbryoAge, transferDate, setTransferDate, eggRetrievalDate, ivfStart, betaHcgDate, setBetaHcgDate } = ivf;
  return (
    <>
      <Text style={fs.label}>{t(lang, 'transferTypeLabel')}</Text>
      <View style={fs.wrap}>
        {(['fresh', 'frozen'] as const).map((v) => (
          <IconChip
            key={v}
            testID={`ivf-transfer-type-${v}`}
            icon={v === 'fresh' ? 'transfer_fresh' : 'transfer_frozen'}
            label={t(lang, v === 'fresh' ? 'freshTransfer' : 'frozenTransfer')}
            on={transferType === v}
            onPress={() => setTransferType(v)}
          />
        ))}
      </View>
      <Text style={fs.label}>{t(lang, 'embryoAgeLabel')}</Text>
      <View style={fs.wrap}>
        {(['day3', 'day5'] as const).map((v) => (
          <IconChip
            key={v}
            testID={`ivf-embryo-age-${v}`}
            icon="embryo"
            label={t(lang, v === 'day3' ? 'day3Embryo' : 'day5Embryo')}
            on={embryoAge === v}
            onPress={() => setEmbryoAge(v)}
          />
        ))}
      </View>
      {/* Not before the cycle start; a fresh transfer not before egg retrieval (same rule as the save) */}
      <QuickDateField
        testID="ivf-transfer-date"
        lang={lang}
        label={t(lang, 'embryoTransferDate')}
        value={transferDate}
        onChange={setTransferDate}
        presets={['today', 'yesterday', 'tomorrow']}
        minDate={(transferType === 'fresh' ? eggRetrievalDate || ivfStart : ivfStart) || undefined}
        optional
        error={transferError}
      />
      {/* A reminder date: usually ahead, so Today and Tomorrow */}
      <QuickDateField
        testID="ivf-betahcg-date"
        lang={lang}
        label={`${t(lang, 'betaHcgReminder')} (${t(lang, 'date')})`}
        value={betaHcgDate}
        onChange={setBetaHcgDate}
        presets={['today', 'tomorrow']}
        minDate={transferDate || undefined}
        optional
      />
    </>
  );
}
