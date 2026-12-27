import { RECORD_DIVIDER } from '../../../theme';
import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Card, EmptyState, ILLUSTRATIONS, InfoNotice, SubPageHeader } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { newestFirst } from '../../../utils/listOrder';
import type { PregnancyLogs } from '../hooks/usePregnancyLogs';
import { styles } from '../styles';
import type { SubPage } from '../utils';
import { VitalsLine } from './VitalsLine';

export function MotherHealthPage({
  lang,
  pregData,
  globalHealthRecords = [],
  logs,
  setSubPage,
  notice,
  parentLabel,
}: {
  lang: Language;
  /** The bottom tab's name she came from, first in the breadcrumb */
  parentLabel: string;
  /** Result of the last save or delete */
  notice?: string;
  pregData: any;
  globalHealthRecords?: any[];
  logs: PregnancyLogs;
  setSubPage: (page: SubPage) => void;
}) {
  const { formatDate } = useDateTimePrefs();
  const { openAddLog, openEditLog, deleteLog } = logs;
  const legacyList = newestFirst(pregData?.activePregnancy?.motherHealthRecords || []);
  // Records kept inside an old pregnancy (before Health Vitals) have no route to edit them
  const healthList = [
    ...globalHealthRecords.map((r) => ({ ...r, editable: Boolean(r.id) })),
    ...legacyList.map((r: any) => ({ ...r, editable: false })),
  ];

  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={[
          { label: parentLabel, onPress: () => setSubPage('root') },
          { label: t(lang, 'homeUtilVitals') },
        ]}
        fullWidthAction={{
          label: `+ ${t(lang, 'addHealthRecordBtn')}`,
          onPress: () => openAddLog('health'),
        }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {notice ? <InfoNotice text={notice} tone="success" /> : null}
        {/* The same records as Home > Health Vitals, so she does not log them twice */}
        <InfoNotice text={t(lang, 'pregVitalsSameNote')} tone="info" />
        {healthList.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.motherHealth} title={t(lang, 'motherHealthTitle')} description={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          healthList.map((r: any, idx: number) => (
            <View key={`hl-${r.id || idx}`} style={styles.subPageItemCard}>
              <Text style={styles.bold}>{formatDate(r.date)}</Text>
              <VitalsLine lang={lang} r={r} />
              <View style={RECORD_DIVIDER} />
              {r.notes ? <Text style={[styles.muted, { marginTop: 4 }]}>{r.notes}</Text> : null}
              {r.editable ? (
                <View style={styles.actionRow}>
                  <TouchableOpacity onPress={() => openEditLog('health', r)} accessibilityRole="button" style={styles.smallBtn}>
                    <Text style={styles.smallBtnTxt}>{t(lang, 'edit')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => deleteLog('health', r)} accessibilityRole="button" style={[styles.smallBtn, styles.dangerBtn]}>
                    <Text style={[styles.smallBtnTxt, styles.dangerBtnTxt]}>{t(lang, 'delete')}</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
