import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Card, EmptyState, ILLUSTRATIONS, InfoNotice, PillBadge, SubPageHeader } from '../../../components/CommonUI';
import { t, translateStatusLabel, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { styles } from '../styles';
import type { PregnancyLogs } from '../hooks/usePregnancyLogs';
import type { SubPage } from '../utils';

export function PregHistoryPage({
  lang,
  pregData,
  logs,
  setSubPage,
  onEndPregnancy,
  notice,
}: {
  lang: Language;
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
          { label: t(lang, 'tab_pregnancy'), onPress: () => setSubPage('root') },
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
            <EmptyState imageSource={ILLUSTRATIONS.pregnancy} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          historyList.map((hp: any, idx: number) => (
            <View key={hp.id || idx} style={styles.subPageItemCard}>
              <View style={styles.rowBetween}>
                <Text style={[styles.bold, { flex: 1 }]}>
                  {t(lang, 'lmpDate')}: {formatDate(hp.lmpDate)} • {t(lang, 'eddLabel')}: {formatDate(hp.eddDate)}
                </Text>
                <PillBadge
                  label={hp.isActive ? t(lang, 'status_active') : translateStatusLabel(lang, hp.status)}
                  tone={hp.isActive ? 'success' : 'teal'}
                />
              </View>
              <Text style={styles.muted}>
                {t(lang, 'weekLabel')} {hp.progress.gestationalWeek}, {t(lang, 'dayLabel')} {hp.progress.gestationalDay}
                {hp.endedAt ? ` • ${t(lang, 'endedOnLabel')} ${formatDate(hp.endedAt)}` : ''}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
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
                  // Closed by mistake: bring it back instead of deleting it
                  <TouchableOpacity onPress={() => restartPregnancy(hp)} accessibilityRole="button" style={styles.smallBtn}>
                    <Text style={styles.smallBtnTxt}>{t(lang, 'restartPregBtn')}</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
