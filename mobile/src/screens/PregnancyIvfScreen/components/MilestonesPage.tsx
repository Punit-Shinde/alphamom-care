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

export function MilestonesPage({
  lang,
  pregData,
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
  logs: PregnancyLogs;
  setSubPage: (page: SubPage) => void;
}) {
  const { formatDate } = useDateTimePrefs();
  const { openAddLog, openEditLog, deleteLog } = logs;
  const milestonesList = newestFirst(pregData?.activePregnancy?.milestones || []);
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={[
          { label: parentLabel, onPress: () => setSubPage('root') },
          { label: t(lang, 'bcMilestones') },
        ]}
        fullWidthAction={{
          label: `+ ${t(lang, 'addMilestoneBtn')}`,
          onPress: () => openAddLog('milestones'),
        }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {notice ? <InfoNotice text={notice} tone="success" /> : null}
        {milestonesList.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.pregMilestones} title={t(lang, 'pregnancyMilestonesTitle')} description={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          milestonesList.map((m: any, idx: number) => (
            <View key={`ms-${m.id || idx}`} style={styles.subPageItemCard}>
              <Text style={styles.bold}>
                {formatDate(m.date)} • {m.title}
              </Text>
              {m.notes ? <Text style={styles.muted}>{m.notes}</Text> : null}
              <View style={RECORD_DIVIDER} />
              {m.id ? (
                <View style={styles.actionRow}>
                  <TouchableOpacity onPress={() => openEditLog('milestones', m)} accessibilityRole="button" style={styles.smallBtn}>
                    <Text style={styles.smallBtnTxt}>{t(lang, 'edit')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => deleteLog('milestones', m)} accessibilityRole="button" style={[styles.smallBtn, styles.dangerBtn]}>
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
