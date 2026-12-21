import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Card, EmptyState, ILLUSTRATIONS, PillBadge, SubPageHeader } from '../../../components/CommonUI';
import { t, translateStatusLabel, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS } from '../../../theme';
import type { IuiForm } from '../hooks/useIuiForm';
import { styles } from '../styles';
import type { SubPage } from '../utils';

export function IuiHistoryPage({
  lang,
  iuiCycles,
  iui,
  setSubPage,
  onCloseCycle,
}: {
  lang: Language;
  /** Completed or cancelled: closes an active cycle. */
  onCloseCycle: (id: string) => void;
  iuiCycles: any[];
  iui: IuiForm;
  setSubPage: (page: SubPage) => void;
}) {
  const { formatDate, formatDateTime } = useDateTimePrefs();
  const { resetIuiForm, setIuiModalOpen, loadIuiForEdit } = iui;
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
        {iuiCycles.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.period} title={t(lang, 'noItemsYet')} compact />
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
              </View>
              <View style={[styles.rowBetween, { marginTop: 6 }]}>
                <PillBadge
                  label={translateStatusLabel(lang, c.status || 'active')}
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
              {(c.timeline || []).map((step: any) => (
                <View key={step.key} style={styles.stepRow}>
                  <View style={[styles.stepDot, step.status === 'completed' && { backgroundColor: COLORS.success }]} />
                  <Text style={styles.stepLabel}>
                    {step.label}: {step.date ? formatDateTime(step.date) : t(lang, 'pendingLabel')}
                  </Text>
                </View>
              ))}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
