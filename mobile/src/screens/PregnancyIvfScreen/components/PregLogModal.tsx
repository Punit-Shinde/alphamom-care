import React from 'react';
import { View } from 'react-native';
import { DialogHeader, FormModal, InfoNotice, LabeledInput, PrimaryButton } from '../../../components/CommonUI';
import { DatePickerField } from '../../../components/DateTimePickers';
import { t, type Language } from '../../../i18n/translations';
import type { PregnancyLogs } from '../hooks/usePregnancyLogs';

export function PregLogModal({ lang, logs }: { lang: Language; logs: PregnancyLogs }) {
  const {
    logModalOpen,
    setLogModalOpen,
    pregLogTab,
    addMilestoneLog,
    addMotherHealthLog,
    addUltrasoundLog,
    logDate,
    setLogDate,
    milestoneTitle,
    setMilestoneTitle,
    milestoneNotes,
    setMilestoneNotes,
    motherWeight,
    setMotherWeight,
    motherBp,
    setMotherBp,
    motherSugar,
    setMotherSugar,
    motherHealthNotes,
    setMotherHealthNotes,
    scanType,
    setScanType,
    scanFindings,
    setScanFindings,
    pregFormError,
    editingLogId,
  } = logs;
  return (
    <FormModal
      visible={logModalOpen}
      onRequestClose={() => setLogModalOpen(false)}
      header={
        <DialogHeader
          title={
            pregLogTab === 'milestones'
              ? t(lang, 'pregnancyMilestonesTitle')
              : pregLogTab === 'health'
              ? t(lang, 'motherHealthTitle')
              : t(lang, 'ultrasoundScansTitle')
          }
          subtitle={editingLogId ? t(lang, 'editEntryTitle') : t(lang, 'pregLogsSub')}
        />
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setLogModalOpen(false)} style={{ flex: 1 }} />
          <PrimaryButton
            label={t(lang, 'save')}
            onPress={
              pregLogTab === 'milestones'
                ? addMilestoneLog
                : pregLogTab === 'health'
                ? addMotherHealthLog
                : addUltrasoundLog
            }
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      {pregFormError ? <InfoNotice text={pregFormError} tone="error" /> : null}
      <DatePickerField label={t(lang, 'date')} value={logDate} onChange={setLogDate} />
      {pregLogTab === 'milestones' ? (
        <>
          <LabeledInput label={t(lang, 'milestoneTitleLabel')} value={milestoneTitle} onChangeText={setMilestoneTitle} />
          <LabeledInput label={t(lang, 'notes')} value={milestoneNotes} onChangeText={setMilestoneNotes} multiline />
        </>
      ) : pregLogTab === 'health' ? (
        <>
          <LabeledInput label={t(lang, 'weightKgLabel')} value={motherWeight} onChangeText={setMotherWeight} keyboardType="numeric" />
          <LabeledInput label={t(lang, 'bloodPressureLabel')} value={motherBp} onChangeText={setMotherBp} />
          <LabeledInput label={t(lang, 'bloodSugarLabel')} value={motherSugar} onChangeText={setMotherSugar} />
          <LabeledInput label={t(lang, 'notes')} value={motherHealthNotes} onChangeText={setMotherHealthNotes} multiline />
        </>
      ) : (
        <>
          <LabeledInput label={t(lang, 'scanTypeLabel')} value={scanType} onChangeText={setScanType} />
          <LabeledInput label={t(lang, 'scanFindingsLabel')} value={scanFindings} onChangeText={setScanFindings} multiline />
        </>
      )}
    </FormModal>
  );
}
