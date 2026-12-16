import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Card, EmptyState, ILLUSTRATIONS, SubPageHeader } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { newestFirst } from '../../../utils/listOrder';
import { getTodayIstDate } from '@shared/dateUtils';
import type { PregnancyLogs } from '../hooks/usePregnancyLogs';
import { styles } from '../styles';
import type { SubPage } from '../utils';

export function MotherHealthPage({
  lang,
  pregData,
  globalHealthRecords = [],
  logs,
  setSubPage,
}: {
  lang: Language;
  pregData: any;
  globalHealthRecords?: any[];
  logs: PregnancyLogs;
  setSubPage: (page: SubPage) => void;
}) {
  const { formatDate } = useDateTimePrefs();
  const { setPregLogTab, setLogDate, setLogModalOpen } = logs;
  const legacyList = newestFirst(pregData?.activePregnancy?.motherHealthRecords || []);
  const healthList = [...globalHealthRecords, ...legacyList];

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
          onPress: () => {
            setPregLogTab('health');
            setLogDate(getTodayIstDate());
            setLogModalOpen(true);
          },
        }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {healthList.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.pregnancy} title={t(lang, 'noItemsYet')} compact />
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
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
