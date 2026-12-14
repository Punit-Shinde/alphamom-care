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

export function ScansPage({
  lang,
  pregData,
  logs,
  setSubPage,
}: {
  lang: Language;
  pregData: any;
  logs: PregnancyLogs;
  setSubPage: (page: SubPage) => void;
}) {
  const { formatDate } = useDateTimePrefs();
  const { setPregLogTab, setLogDate, setLogModalOpen } = logs;
  const scansList = newestFirst(pregData?.activePregnancy?.ultrasoundRecords || []);
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={[
          { label: t(lang, 'tab_pregnancy'), onPress: () => setSubPage('root') },
          { label: t(lang, 'bcScans') },
        ]}
        fullWidthAction={{
          label: `+ ${t(lang, 'addScanRecordBtn')}`,
          onPress: () => {
            setPregLogTab('scans');
            setLogDate(getTodayIstDate());
            setLogModalOpen(true);
          },
        }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {scansList.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.pregnancy} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          scansList.map((u: any, idx: number) => (
            <View key={`sc-${u.id || idx}`} style={styles.subPageItemCard}>
              <Text style={styles.bold}>
                {formatDate(u.date)} — {u.scanType}
              </Text>
              {u.findings ? <Text style={styles.muted}>{u.findings}</Text> : null}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
