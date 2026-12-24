import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Card, EmptyState, ILLUSTRATIONS, InfoNotice, PillBadge, SubPageHeader } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS } from '../../../theme';
import type { IuiForm } from '../hooks/useIuiForm';
import { styles } from '../styles';
import { cycleStatusText, testResultText, timelineStepLabel, type SubPage } from '../utils';

export function IuiHistoryPage({
  lang,
  iuiCycles,
  iui,
  setSubPage,
  onCloseCycle,
  notice,
}: {
  lang: Language;
  /** Result of the last save, close or delete */
  notice?: string;
  /** Completed or cancelled: closes an active cycle. */
  onCloseCycle: (id: string) => void;
  iuiCycles: any[];
  iui: IuiForm;
  setSubPage: (page: SubPage) => void;
}) {
  const { formatDate, formatTime } = useDateTimePrefs();
  const { resetIuiForm, setIuiModalOpen, loadIuiForEdit, deleteIuiCycle } = iui;
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={[
          { label: t(lang, 'tab_pregnancy'), onPress: () => setSubPage('root') },
          { label: t(lang, 'bcIuiHistory') },
        ]}
        subtitle={t(lang, 'iuiHistorySub')}
        fullWidthAction={{
          label: t(lang, 'logIuiCycle'),
          onPress: () => {
            resetIuiForm();
            setIuiModalOpen(true);
          },
        }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {notice ? <InfoNotice text={notice} tone="success" /> : null}
        {iuiCycles.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.iuiCare} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          iuiCycles.map((c) => (
            <View key={c.id} style={styles.subPageItemCard}>
              <View style={styles.rowBetween}>
                <Text style={[styles.bold, { flex: 1 }]}>
                  {c.startDate
                    ? formatDate(c.startDate)
                    : c.iuiProcedureDate
                      ? `${t(lang, 'iuiProcedureDate')}: ${formatDate(c.iuiProcedureDate)}`
                      : '—'}{' '}
                  • {c.clinicName || '—'}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    loadIuiForEdit(c);
                    setIuiModalOpen(true);
                  }}
                  accessibilityRole="button"
                  style={styles.smallBtn}
                >
                  <Text style={styles.smallBtnTxt}>{t(lang, 'edit')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => deleteIuiCycle(c.id)} accessibilityRole="button" style={[styles.smallBtn, { marginLeft: 6 }]}>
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
                {t(lang, 'doctorPrefix')} {c.doctorName || '—'}
                {c.triggerInjectionDate && c.triggerInjectionTime ? ` • ${t(lang, 'histTriggerTime')}: ${formatTime(c.triggerInjectionTime)}` : ''}
              </Text>
              {(c.follicleMonitoring || []).map((r: any, i: number) => (
                <Text key={`f-${i}`} style={styles.muted}>
                  • {t(lang, 'histFollicle')} ({formatDate(r.date)}): {r.details}
                </Text>
              ))}
              {(c.ovulationMonitoring || []).map((r: any, i: number) => (
                <Text key={`o-${i}`} style={styles.muted}>
                  • {t(lang, 'histOvulation')} ({formatDate(r.date)}): {r.details}
                </Text>
              ))}
              <View style={{ marginTop: 8 }}>
                {(c.timeline || []).map((step: any) => (
                  <View key={step.key} style={styles.stepRow}>
                    <View style={[styles.stepDot, step.status === 'completed' && { backgroundColor: COLORS.success }]} />
                    <Text style={styles.stepLabel}>
                      {timelineStepLabel(lang, 'iui', step, c)}: {step.date ? formatDate(step.date) : t(lang, 'pendingLabel')}{' '}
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
