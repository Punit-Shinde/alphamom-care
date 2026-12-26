import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { DialogHeader, FormModal, LabeledInput, PrimaryButton } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { PAUSE_REASON_KEYS, RESUME_REASON_KEYS } from '../utils';
import { styles } from '../styles';
import { offerPharmacyRestock } from '../../../services/pharmacyRestock';

export function StatusReasonModal({
  lang,
  statusReasonTarget,
  setStatusReasonTarget,
  statusPreset,
  setStatusPreset,
  statusCustomNote,
  setStatusCustomNote,
  executePauseOrResume,
}: {
  lang: Language;
  statusReasonTarget: { medicine: any; mode: 'pause' | 'resume' } | null;
  setStatusReasonTarget: (target: { medicine: any; mode: 'pause' | 'resume' } | null) => void;
  statusPreset: string;
  setStatusPreset: React.Dispatch<React.SetStateAction<string>>;
  statusCustomNote: string;
  setStatusCustomNote: (value: string) => void;
  executePauseOrResume: () => void | Promise<void>;
}) {
  return (
    <FormModal
      visible={Boolean(statusReasonTarget)}
      onRequestClose={() => setStatusReasonTarget(null)}
      header={
        <DialogHeader
          title={t(lang, statusReasonTarget?.mode === 'pause' ? 'pauseReasonTitle' : 'resumeReasonTitle')}
          subtitle={
            statusReasonTarget?.medicine?.medicineName
              ? `${statusReasonTarget.medicine.medicineName} • ${t(lang, statusReasonTarget.mode === 'pause' ? 'pauseReasonSub' : 'resumeReasonSub')}`
              : t(lang, statusReasonTarget?.mode === 'pause' ? 'pauseReasonSub' : 'resumeReasonSub')
          }
        />
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton
            label={t(lang, 'cancel')}
            tone="cancel"
            onPress={() => setStatusReasonTarget(null)}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            label={t(lang, statusReasonTarget?.mode === 'pause' ? 'pauseConfirmBtn' : 'resumeConfirmBtn')}
            onPress={() => {
              const restock =
                statusReasonTarget?.mode === 'pause' && statusPreset === t(lang, 'pauseReason_outOfStock');
              const name = statusReasonTarget?.medicine?.medicineName;
              // Returned so the button stays busy (and cannot be tapped twice) until it is saved
              return Promise.resolve(executePauseOrResume()).then(() => {
                if (restock) offerPharmacyRestock(lang, name);
              });
            }}
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      <View style={styles.chipWrap}>
        {(statusReasonTarget?.mode === 'pause' ? PAUSE_REASON_KEYS : RESUME_REASON_KEYS).map((key) => {
          const lbl = t(lang, key);
          const active = statusPreset === lbl;
          return (
            <TouchableOpacity
              key={key}
              activeOpacity={0.78}
              onPress={() => setStatusPreset((prev) => (prev === lbl ? '' : lbl))}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{lbl}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <LabeledInput
        label={t(lang, 'skipReasonLabel')}
        value={statusCustomNote}
        onChangeText={setStatusCustomNote}
        placeholder={t(lang, 'skipReasonPlaceholder')}
        multiline
      />
    </FormModal>
  );
}
