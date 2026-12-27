import { RECORD_DIVIDER } from '../../../theme';
import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Card, EmptyState, ILLUSTRATIONS, InfoNotice, PillBadge, SubPageHeader } from '../../../components/CommonUI';
import { gestationalAgeOf, t, translateStatusLabel, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { styles } from '../styles';
import type { PregnancyLogs } from '../hooks/usePregnancyLogs';
import type { SubPage } from '../utils';
import { DateLine } from './DateLine';

export function PregHistoryPage({
  lang,
  pregData,
  logs,
  setSubPage,
  onEndPregnancy,
  notice,
  parentLabel,
}: {
  lang: Language;
  /** The bottom tab's name she came from, first in the breadcrumb */
  parentLabel: string;
  /** Result of the last restart or edit */
  notice?: string;
  pregData: any;
  logs: PregnancyLogs;
  setSubPage: (page: SubPage) => void;
  /** Baby born or pregnancy ended: closes the active pregnancy. */
  onEndPregnancy: (id: string) => void;
}) {
  const { openStartPregnancy, openEditPregnancy, restartPregnancy } = logs;
  const { formatDate } = useDateTimePrefs();
  const historyList: any[] = pregData?.history || [];
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={[
          { label: parentLabel, onPress: () => setSubPage('root') },
          { label: t(lang, 'pregnancyHistoryTitle') },
        ]}
        subtitle={t(lang, 'pregHistorySub')}
        fullWidthAction={
          pregData?.activePregnancy
            ? { label: `+ ${t(lang, 'startNewPregnancy')}`, onPress: openStartPregnancy }
            : undefined
        }
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        {notice ? <InfoNotice text={notice} tone="success" /> : null}
        {historyList.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.pregHistory} title={t(lang, 'pregnancyHistoryTitle')} description={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          historyList.map((hp: any, idx: number) => (
            <View key={hp.id || idx} style={styles.subPageItemCard}>
              <View style={[styles.rowBetween, { alignItems: 'flex-start', flexWrap: 'nowrap' }]}>
                <View style={{ flex: 1 }}>
                  <DateLine label={t(lang, 'lmpDate')} date={formatDate(hp.lmpDate)} />
                  <DateLine label={t(lang, 'eddLabel')} date={formatDate(hp.eddDate)} />
                </View>
                <PillBadge
                  label={hp.isActive ? t(lang, 'status_active') : translateStatusLabel(lang, hp.status)}
                  tone={hp.isActive ? 'success' : 'teal'}
                />
              </View>
              <Text style={styles.muted}>
                {gestationalAgeOf(lang, hp.progress)}
                {hp.endedAt ? ` • ${t(lang, 'endedOnLabel')} ${formatDate(hp.endedAt)}` : ''}
              </Text>
              <View style={RECORD_DIVIDER} />
              <View style={styles.actionRow}>
                {hp.isActive ? (
                  <>
                    <TouchableOpacity onPress={() => openEditPregnancy(hp)} accessibilityRole="button" style={styles.smallBtn}>
                      <Text style={styles.smallBtnTxt}>{t(lang, 'edit')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => onEndPregnancy(hp.id)} accessibilityRole="button" style={styles.smallBtn}>
                      <Text style={styles.smallBtnTxt}>{t(lang, 'endPregnancyBtn')}</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  // Closed by mistake (also "Baby born" tapped by mistake): bring it back instead
                  // of deleting it. Says what it does, and asks first.
                  <View style={{ flex: 1 }}>
                    <Text style={styles.muted}>{t(lang, 'pregMarkOngoingHint')}</Text>
                    <TouchableOpacity
                      onPress={() => restartPregnancy(hp)}
                      accessibilityRole="button"
                      style={[styles.smallBtn, { alignSelf: 'flex-start', marginTop: 6 }]}
                    >
                      <Text style={styles.smallBtnTxt}>{t(lang, 'pregMarkOngoingBtn')}</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
