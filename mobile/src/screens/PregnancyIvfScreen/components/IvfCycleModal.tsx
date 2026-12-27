import React from 'react';
import { Text, View } from 'react-native';
import { CollapsibleSection, DialogHeader, FormModal, InfoNotice, LabeledInput, PrimaryButton } from '../../../components/CommonUI';
import { FieldError, FormCard, NumberStepper, QuickDateField } from '../../../components/FormKit';
import { INPUT_LIMITS } from '@shared/inputRules';
import { t, type Language } from '../../../i18n/translations';
import type { IvfForm } from '../hooks/useIvfForm';
import { styles } from '../styles';
import { splitError } from './pregForm/fieldError';
import { ResultTiles } from './pregForm/ResultTiles';
import { TransferFields } from './TransferFields';

/**
 * IVF cycle in four numbered cards (cycle, egg retrieval, transfer, test result), with the long
 * notes (stimulation, monitoring, fertilization, freezing, transfer details) closed at the end.
 */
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
    transferDetails,
    setTransferDetails,
    betaHcgResult,
    setBetaHcgResult,
    editingIvf,
  } = ivf;
  const loggedEmbryoDev: any[] = editingIvf?.embryoDevelopment || [];
  const err = splitError(lang, ivfFormError, {
    inputIvfEmpty: 'start',
    inputCountWhole: 'counts',
    inputTransferBeforeStart: 'transfer',
    inputTransferBeforeRetrieval: 'transfer',
  });
  const extraFilled = [stimStart, stimNotes, follicleNote, scanBloodNote, fertUpdates, embryoDevNote, freezingDetails, transferDetails].filter((x) =>
    x.trim()
  ).length;
  const count = { step: 1, min: INPUT_LIMITS.ivfCount.min, max: INPUT_LIMITS.ivfCount.max, startFrom: 1 };

  return (
    <FormModal
      visible={ivfModalOpen}
      onRequestClose={() => setIvfModalOpen(false)}
      header={<DialogHeader title={editingIvfId ? t(lang, 'updateIvfRecord') : t(lang, 'sub_ivf')} subtitle={t(lang, 'ivfHistorySub')} />}
      footer={
        <View>
          {err.marked ? <InfoNotice text={t(lang, 'medFixMarkedFields')} tone="error" /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setIvfModalOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton
              label={editingIvfId ? t(lang, 'updateIvfRecord') : t(lang, 'saveIvfCycle')}
              onPress={() => saveIvfCycle()}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      }
    >
      {err.top ? <InfoNotice text={err.top} tone="error" /> : null}
      <FormCard step={1} title={t(lang, 'pfCycleClinic')} subtitle={t(lang, 'pfCycleClinicHintLine')}>
        <QuickDateField
          testID="ivf-start-date"
          lang={lang}
          label={t(lang, 'ivfStartDate')}
          value={ivfStart}
          onChange={setIvfStart}
          optional
          error={err.of('start')}
        />
        <LabeledInput label={t(lang, 'fertilityClinicDetails')} value={ivfClinic} onChangeText={setIvfClinic} placeholder={t(lang, 'clinicName')} />
        <LabeledInput label={t(lang, 'doctorName')} value={ivfDoctor} onChangeText={setIvfDoctor} />
      </FormCard>

      <FormCard step={2} title={t(lang, 'pfEggRetrieval')} subtitle={t(lang, 'pfEggRetrievalHintLine')}>
        <QuickDateField
          testID="ivf-egg-date"
          lang={lang}
          label={t(lang, 'eggRetrievalDate')}
          value={eggRetrievalDate}
          onChange={setEggRetrievalDate}
          minDate={ivfStart || undefined}
          optional
        />
        {/* Typed counts are sent as typed, so a wrong one is refused with its reason, not dropped */}
        <NumberStepper
          testID="ivf-eggs"
          title={t(lang, 'eggsRetrievedCount')}
          value={eggsRetrieved}
          onChange={setEggsRetrieved}
          minusLabel={t(lang, 'qtyLess')}
          plusLabel={t(lang, 'qtyMore')}
          {...count}
        />
        <NumberStepper
          testID="ivf-frozen"
          title={t(lang, 'embryosFrozenCount')}
          value={embryosFrozen}
          onChange={setEmbryosFrozen}
          minusLabel={t(lang, 'qtyLess')}
          plusLabel={t(lang, 'qtyMore')}
          {...count}
        />
        <FieldError text={err.of('counts')} />
      </FormCard>

      <FormCard step={3} title={t(lang, 'pfEmbryoTransfer')} subtitle={t(lang, 'pfEmbryoTransferHintLine')}>
        <TransferFields lang={lang} ivf={ivf} transferError={err.of('transfer')} />
      </FormCard>

      <FormCard step={4} title={t(lang, 'pfPregTest')} subtitle={t(lang, 'pfPregTestHintLine')}>
        <ResultTiles lang={lang} label={t(lang, 'betaHcgResult')} value={betaHcgResult} onChange={setBetaHcgResult} testIDPrefix="ivf-result" />
      </FormCard>

      <CollapsibleSection title={t(lang, 'advIvfTitle')} subtitle={t(lang, 'advIvfSub')} badgeText={`${extraFilled} ${t(lang, 'filledSuffix')}`}>
        <QuickDateField
          testID="ivf-stim-date"
          lang={lang}
          label={t(lang, 'stimStartDate')}
          value={stimStart}
          onChange={setStimStart}
          minDate={ivfStart || undefined}
          optional
        />
        <LabeledInput label={t(lang, 'stimPhaseDetails')} value={stimNotes} onChangeText={setStimNotes} voice />
        <LabeledInput label={t(lang, 'follicleMonitoring')} value={follicleNote} onChangeText={setFollicleNote} voice />
        <LabeledInput label={t(lang, 'scanBloodRecord')} value={scanBloodNote} onChangeText={setScanBloodNote} voice />
        <LabeledInput label={t(lang, 'fertilizationUpdates')} value={fertUpdates} onChangeText={setFertUpdates} voice />
        <LabeledInput label={t(lang, 'embryoDevRecord')} value={embryoDevNote} onChangeText={setEmbryoDevNote} voice />
        {loggedEmbryoDev.length > 0 ? (
          <View style={{ marginTop: -4, marginBottom: 12 }}>
            <Text style={styles.muted}>{t(lang, 'histEmbryoDevLogged')}:</Text>
            {loggedEmbryoDev.map((ed: any, i: number) => (
              <Text key={`ed-${i}`} style={styles.muted}>
                • {ed.day ? `${ed.day}: ` : ''}
                {ed.count}
              </Text>
            ))}
          </View>
        ) : null}
        <LabeledInput label={t(lang, 'embryoFreezingDetails')} value={freezingDetails} onChangeText={setFreezingDetails} voice />
        <LabeledInput label={t(lang, 'embryoTransferDetails')} value={transferDetails} onChangeText={setTransferDetails} voice />
      </CollapsibleSection>
    </FormModal>
  );
}
