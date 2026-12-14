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

export function MilestonesPage({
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
  const milestonesList = newestFirst(pregData?.activePregnancy?.milestones || []);
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={[
          { label: t(lang, 'tab_pregnancy'), onPress: () => setSubPage('root') },
          { label: t(lang, 'bcMilestones') },
        ]}
        fullWidthAction={{
          label: `+ ${t(lang, 'addMilestoneBtn')}`,
          onPress: () => {
            setPregLogTab('milestones');
            setLogDate(getTodayIstDate());
            setLogModalOpen(true);
          },
        }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {milestonesList.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.pregnancy} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          milestonesList.map((m: any, idx: number) => (
            <View key={`ms-${m.id || idx}`} style={styles.subPageItemCard}>
              <Text style={styles.bold}>
                {formatDate(m.date)} — {m.title}
              </Text>
              {m.notes ? <Text style={styles.muted}>{m.notes}</Text> : null}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
