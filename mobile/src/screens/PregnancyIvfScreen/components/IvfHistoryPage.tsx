import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Card, EmptyState, ILLUSTRATIONS, InfoNotice, PillBadge, SubPageHeader } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS } from '../../../theme';
import type { IvfForm } from '../hooks/useIvfForm';
import { styles } from '../styles';
import { cycleStatusText, ivfCycleHeadingDate, testResultText, timelineStepLabel, type SubPage } from '../utils';

export function IvfHistoryPage({
  lang,
  ivfCycles,
  ivf,
  setSubPage,
  onCloseCycle,
  notice,
}: {
  lang: Language;
  /** Result of the last save, close or delete */
  notice?: string;
  /** Completed or cancelled: closes an active cycle. */
  onCloseCycle: (id: string) => void;
  ivfCycles: any[];
  ivf: IvfForm;
  setSubPage: (page: SubPage) => void;
}) {
  const { formatDate } = useDateTimePrefs();
  const { resetIvfForm, setIvfModalOpen, loadIvfForEdit, deleteIvfCycle } = ivf;
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={[
          { label: t(lang, 'tab_pregnancy'), onPress: () => setSubPage('root') },
          { label: t(lang, 'bcIvfHistory') },
        ]}
        subtitle={t(lang, 'ivfHistorySub')}
        fullWidthAction={{
          label: t(lang, 'logIvfCycle'),
          onPress: () => {
            resetIvfForm();
            setIvfModalOpen(true);
          },
        }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {notice ? <InfoNotice text={notice} tone="success" /> : null}
        {ivfCycles.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.pregnancy} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          ivfCycles.map((c) => (
            <View key={c.id} style={styles.subPageItemCard}>
              <View style={styles.rowBetween}>
                <Text style={[styles.bold, { flex: 1 }]}>
                  {ivfCycleHeadingDate(lang, c, formatDate)} • {c.clinicName || '—'}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    loadIvfForEdit(c);
                    setIvfModalOpen(true);
                  }}
                  accessibilityRole="button"
                  style={styles.smallBtn}
                >
                  <Text style={styles.smallBtnTxt}>{t(lang, 'edit')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => deleteIvfCycle(c.id)} accessibilityRole="button" style={[styles.smallBtn, { marginLeft: 6 }]}>
                  <Text style={styles.smallBtnTxt}>{t(lang, 'delete')}</Text>
                </TouchableOpacity>
              </View>
              <View style={[styles.rowBetween, { marginTop: 6 }]}>
                <PillBadge
                  label={cycleStatusText(lang, c.status)}
                  tone={(c.status || 'active') === 'active' ? 'success' : 'teal'}
                />
                {(c.status || 'active') === 'active' ? (
                  <TouchableOpacity
                    onPress={() => onCloseCycle(c.id)}
                    accessibilityRole="button"
                    style={styles.smallBtn}
                  >
                    <Text style={styles.smallBtnTxt}>{t(lang, 'closeCycleBtn')}</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
              <Text style={styles.muted}>
                {t(lang, 'doctorPrefix')} {c.doctorName || '—'} • {t(lang, 'embryosFrozenCount')}: {c.embryosFrozen ?? '—'}
              </Text>
              {/* Everything logged on the cycle, so nothing saved is hidden */}
              {[
                [t(lang, 'histStimNotes'), c.stimulationPhaseNotes],
                [t(lang, 'histEggsRetrieved'), c.eggsRetrieved ?? ''],
                [t(lang, 'histFertilization'), c.fertilizationUpdates],
                [t(lang, 'histFreezing'), c.freezingDetails],
                [t(lang, 'histTransferDetails'), c.embryoTransferDetails],
              ]
                .filter(([, v]) => String(v ?? '').trim())
                .map(([label, v]) => (
                  <Text key={String(label)} style={styles.muted}>
                    • {label}: {String(v)}
                  </Text>
                ))}
              {(c.embryoDevelopment || []).map((ed: any, i: number) => (
                <Text key={`e-${i}`} style={styles.muted}>
                  • {t(lang, 'histEmbryoDev')}{ed.day ? ` (${ed.day})` : ''}: {ed.count}
                </Text>
              ))}
              {(c.follicleRecords || []).map((fr: any, i: number) => (
                <Text key={`f-${i}`} style={styles.muted}>
                  • {t(lang, 'histFollicle')} ({formatDate(fr.date)}): {fr.summary}
                </Text>
              ))}
              {(c.ultrasoundBloodRecords || []).map((ur: any, i: number) => (
                <Text key={`u-${i}`} style={styles.muted}>
                  • {t(lang, 'histScanBlood')} ({formatDate(ur.date)}): {ur.result}
                </Text>
              ))}
              <View style={{ marginTop: 8 }}>
                {(c.timeline || []).map((step: any) => (
                  <View key={step.key} style={styles.stepRow}>
                    <View style={[styles.stepDot, step.status === 'completed' && { backgroundColor: COLORS.success }]} />
                    <Text style={styles.stepLabel}>
                      {timelineStepLabel(lang, 'ivf', step, c)}: {step.date ? formatDate(step.date) : t(lang, 'pendingLabel')}{' '}
                      {step.detail ? `(${testResultText(lang, step.detail)})` : ''}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
