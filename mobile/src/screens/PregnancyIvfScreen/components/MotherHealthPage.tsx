import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Card, EmptyState, ILLUSTRATIONS, InfoNotice, SubPageHeader } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { newestFirst } from '../../../utils/listOrder';
import type { PregnancyLogs } from '../hooks/usePregnancyLogs';
import { styles } from '../styles';
import type { SubPage } from '../utils';

export function MotherHealthPage({
  lang,
  pregData,
  globalHealthRecords = [],
  logs,
  setSubPage,
  notice,
}: {
  lang: Language;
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
          { label: t(lang, 'tab_pregnancy'), onPress: () => setSubPage('root') },
          { label: t(lang, 'bcHealthLog') },
        ]}
        fullWidthAction={{
          label: `+ ${t(lang, 'addHealthRecordBtn')}`,
          onPress: () => openAddLog('health'),
        }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {notice ? <InfoNotice text={notice} tone="success" /> : null}
        {healthList.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.motherHealth} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          healthList.map((r: any, idx: number) => (
            <View key={`hl-${r.id || idx}`} style={styles.subPageItemCard}>
              <Text style={styles.bold}>{formatDate(r.date)}</Text>
              <Text style={styles.muted}>
                {t(lang, 'weightKgLabel')}: {r.weightKg || '—'} • {t(lang, 'bloodPressureLabel')}:{' '}
                {r.bloodPressure || '—'} • {t(lang, 'bloodSugarLabel')}: {r.bloodSugar || '—'}
              </Text>
              {r.notes ? <Text style={[styles.muted, { marginTop: 4 }]}>{r.notes}</Text> : null}
              {r.editable ? (
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <TouchableOpacity onPress={() => openEditLog('health', r)} accessibilityRole="button" style={styles.smallBtn}>
                    <Text style={styles.smallBtnTxt}>{t(lang, 'edit')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => deleteLog('health', r)} accessibilityRole="button" style={styles.smallBtn}>
                    <Text style={styles.smallBtnTxt}>{t(lang, 'delete')}</Text>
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
