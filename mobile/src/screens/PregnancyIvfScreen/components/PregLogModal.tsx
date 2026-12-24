import { getTodayIstDate } from '@shared/dateUtils';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { AppIcon, DialogHeader, FormModal, InfoNotice, LabeledInput, PrimaryButton } from '../../../components/CommonUI';
import { QuickDateField, formStyles as fs } from '../../../components/FormKit';
import { t, type Language } from '../../../i18n/translations';
import type { AppIconName } from '../../../utils/appIcons';
import type { PregnancyLogs } from '../hooks/usePregnancyLogs';
import type { PregLogTab } from '../utils';
import { splitError } from './pregForm/fieldError';
import { ScanTypeField } from './pregForm/ScanTypeField';
import { VitalsFields } from './pregForm/VitalsFields';

const TABS: { value: PregLogTab; key: 'pfTabMilestone' | 'pfTabVitals' | 'pfTabScan'; icon: AppIconName }[] = [
  { value: 'milestones', key: 'pfTabMilestone', icon: 'milestone' },
  { value: 'health', key: 'pfTabVitals', icon: 'blood_pressure' },
  { value: 'scans', key: 'pfTabScan', icon: 'scan_report' },
];

/**
 * Add or edit a milestone, a health record or a scan. A new entry can switch kind with the tabs;
 * a saved one keeps its kind. The date is one tap (today / yesterday), never in the future.
 */
export function PregLogModal({
  lang,
  logs,
  healthRecords = [],
}: {
  lang: Language;
  logs: PregnancyLogs;
  /** Her saved health records, so the steppers start from her last values */
  healthRecords?: any[];
}) {
  const {
    logModalOpen,
    setLogModalOpen,
    pregLogTab,
    setPregLogTab,
    addMilestoneLog,
    addMotherHealthLog,
    addUltrasoundLog,
    logDate,
    setLogDate,
    milestoneTitle,
    setMilestoneTitle,
    milestoneNotes,
    setMilestoneNotes,
    scanType,
    setScanType,
    scanFindings,
    setScanFindings,
    pregFormError,
    editingLogId,
  } = logs;
  const err = splitError(lang, pregFormError, {
    pregMilestoneTitleRequired: 'title',
    pregScanTypeRequired: 'scan',
    inputVitalsWeight: 'weight',
    inputVitalsBp: 'bp',
    inputVitalsSugar: 'sugar',
  });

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
        <View>
          {err.marked ? <InfoNotice text={t(lang, 'medFixMarkedFields')} tone="error" /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setLogModalOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton
              label={t(lang, 'save')}
              onPress={pregLogTab === 'milestones' ? addMilestoneLog : pregLogTab === 'health' ? addMotherHealthLog : addUltrasoundLog}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      }
    >
      {err.top ? <InfoNotice text={err.top} tone="error" /> : null}
      {!editingLogId ? (
        <View style={fs.tabs} accessibilityRole="tablist">
          {TABS.map((x) => {
            const on = pregLogTab === x.value;
            return (
              <TouchableOpacity
                key={x.value}
                testID={`preg-log-tab-${x.value}`}
                onPress={() => {
                  setPregLogTab(x.value);
                  // Clears the last refusal, which was about the other kind
                  setLogModalOpen(true);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[fs.tab, on && fs.tabOn]}
              >
                <AppIcon name={x.icon} size={17} />
                <Text style={[fs.tabText, on && fs.tabTextOn]} numberOfLines={1}>
                  {t(lang, x.key)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      ) : null}
      <QuickDateField
        testID="preg-log-date"
        lang={lang}
        label={t(lang, 'date')}
        value={logDate}
        onChange={setLogDate}
        maxDate={getTodayIstDate()}
      />
      {pregLogTab === 'milestones' ? (
        <>
          <LabeledInput label={t(lang, 'milestoneTitleLabel')} value={milestoneTitle} onChangeText={setMilestoneTitle} error={err.of('title')} />
          <LabeledInput label={t(lang, 'notes')} value={milestoneNotes} onChangeText={setMilestoneNotes} multiline />
        </>
      ) : pregLogTab === 'health' ? (
        <VitalsFields lang={lang} logs={logs} healthRecords={healthRecords} errorOf={err.of} />
      ) : (
        <>
          {/* Keyed by the dialog's open state: "Other" starts closed each time it opens */}
          <ScanTypeField key={logModalOpen ? 'open' : 'closed'} lang={lang} value={scanType} onChange={setScanType} error={err.of('scan')} />
          <LabeledInput label={t(lang, 'scanFindingsLabel')} value={scanFindings} onChangeText={setScanFindings} multiline />
        </>
      )}
    </FormModal>
  );
}
