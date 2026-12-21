import React from 'react';
import { Text, View } from 'react-native';
import { CollapsibleSection, DialogHeader, FormModal, InfoNotice, LabeledInput, PrimaryButton } from '../../../components/CommonUI';
import { DatePickerField } from '../../../components/DateTimePickers';
import { t, type Language } from '../../../i18n/translations';
import type { IvfForm } from '../hooks/useIvfForm';
import { styles } from '../styles';
import { TransferFields } from './TransferFields';

export function IvfCycleModal({ lang, ivf }: { lang: Language; ivf: IvfForm }) {
  const {
    ivfModalOpen,
    setIvfModalOpen,
    editingIvfId,
    saveIvfCycle,
    ivfFormError,
    ivfStart,
    setIvfStart,
    ivfClinic,
    setIvfClinic,
    ivfDoctor,
    setIvfDoctor,
    eggRetrievalDate,
    setEggRetrievalDate,
    stimStart,
    setStimStart,
    stimNotes,
    setStimNotes,
    follicleNote,
    setFollicleNote,
    scanBloodNote,
    setScanBloodNote,
    eggsRetrieved,
    setEggsRetrieved,
    fertUpdates,
    setFertUpdates,
    embryoDevNote,
    setEmbryoDevNote,
    embryosFrozen,
    setEmbryosFrozen,
    freezingDetails,
    setFreezingDetails,
    editingIvf,
  } = ivf;
  const loggedEmbryoDev: any[] = editingIvf?.embryoDevelopment || [];
  return (
    <FormModal
      visible={ivfModalOpen}
      onRequestClose={() => setIvfModalOpen(false)}
      header={
        <DialogHeader
          title={editingIvfId ? t(lang, 'updateIvfRecord') : t(lang, 'sub_ivf')}
          subtitle={t(lang, 'ivfHistorySub')}
        />
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setIvfModalOpen(false)} style={{ flex: 1 }} />
          <PrimaryButton label={editingIvfId ? t(lang, 'updateIvfRecord') : t(lang, 'saveIvfCycle')} onPress={() => saveIvfCycle()} style={{ flex: 1 }} />
        </View>
      }
    >
      {ivfFormError ? <InfoNotice text={ivfFormError} tone="error" /> : null}
      <DatePickerField label={t(lang, 'ivfStartDate')} value={ivfStart} onChange={setIvfStart} optional />
      <LabeledInput label={t(lang, 'fertilityClinicDetails')} value={ivfClinic} onChangeText={setIvfClinic} placeholder={t(lang, 'clinicName')} />
      <LabeledInput label={t(lang, 'doctorName')} value={ivfDoctor} onChangeText={setIvfDoctor} />
      <DatePickerField label={t(lang, 'eggRetrievalDate')} value={eggRetrievalDate} initialFocusDate={stimStart || ivfStart} minDate={ivfStart || undefined} onChange={setEggRetrievalDate} optional />
      <TransferFields lang={lang} ivf={ivf} />

      <CollapsibleSection
        title={t(lang, 'advIvfTitle')}
        subtitle={t(lang, 'advIvfSub')}
        badgeText={`${[stimStart, stimNotes, follicleNote, scanBloodNote, eggsRetrieved, fertUpdates, embryoDevNote, embryosFrozen, freezingDetails].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
      >
        <DatePickerField label={t(lang, 'stimStartDate')} value={stimStart} initialFocusDate={ivfStart} minDate={ivfStart || undefined} onChange={setStimStart} optional />
        <LabeledInput label={t(lang, 'stimPhaseDetails')} value={stimNotes} onChangeText={setStimNotes} voice />
        <LabeledInput label={t(lang, 'follicleMonitoring')} value={follicleNote} onChangeText={setFollicleNote} voice />
        <LabeledInput label={t(lang, 'scanBloodRecord')} value={scanBloodNote} onChangeText={setScanBloodNote} voice />
        <LabeledInput label={t(lang, 'eggsRetrievedCount')} value={eggsRetrieved} onChangeText={setEggsRetrieved} keyboardType="numeric" />
        <LabeledInput label={t(lang, 'fertilizationUpdates')} value={fertUpdates} onChangeText={setFertUpdates} voice />
        <LabeledInput label={t(lang, 'embryoDevRecord')} value={embryoDevNote} onChangeText={setEmbryoDevNote} voice />
        {loggedEmbryoDev.length > 0 ? (
          <View style={{ marginTop: -4, marginBottom: 12 }}>
            <Text style={styles.muted}>{t(lang, 'histEmbryoDevLogged')}:</Text>
            {loggedEmbryoDev.map((ed: any, i: number) => (
              <Text key={`ed-${i}`} style={styles.muted}>
                • {ed.day ? `${ed.day}: ` : ''}{ed.count}
              </Text>
            ))}
          </View>
        ) : null}
        <LabeledInput label={t(lang, 'embryosFrozenCount')} value={embryosFrozen} onChangeText={setEmbryosFrozen} keyboardType="numeric" />
        <LabeledInput label={t(lang, 'embryoFreezingDetails')} value={freezingDetails} onChangeText={setFreezingDetails} voice />
      </CollapsibleSection>
    </FormModal>
  );
}
