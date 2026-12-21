import React, { useRef } from 'react';
import { Image, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { BabySizeIllustration } from '../../../components/BabySizeIllustration';
import {
  Card,
  Footnote,
  ILLUSTRATIONS,
  JourneyMedicinesCard,
  PillBadge,
  PrimaryButton,
  SectionTitle,
  SummaryLinkCard,
} from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS, PALETTE, RADII } from '../../../theme';
import type { PregnancyLogs } from '../hooks/usePregnancyLogs';
import { styles } from '../styles';
import type { SubPage } from '../utils';
import { isPastDueDate } from '../closeRecords';
import { StartPregnancyFields } from './ActivatePregnancyModal';

/** E. PREGNANCY TRACKER tab of the root page. */
export function PregnancyTrackerSection({
  lang,
  pregData,
  globalHealthRecords = [],
  medicines,
  logs,
  setSelectedWeekInfo,
  setSubPage,
  onEndPregnancy,
}: {
  lang: Language;
  pregData: any;
  globalHealthRecords?: any[];
  medicines: any[];
  logs: PregnancyLogs;
  setSelectedWeekInfo: (info: any | null) => void;
  setSubPage: (page: SubPage) => void;
  onEndPregnancy: (id: string) => void;
}) {
  const { formatDate } = useDateTimePrefs();
  const { activatePregnancyMode, openEditPregnancy } = logs;
  const totalHealthCount =
    globalHealthRecords.length + (pregData?.activePregnancy?.motherHealthRecords || []).length;
  // The weekly timeline opens at the current week instead of week 1
  const timelineRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrolledToWeek = useRef(false);
  return (
    <>
      {pregData?.activePregnancy ? (
        <>
          <Card>
            <View
              style={[
                styles.rowBetween,
                {
                  paddingBottom: 10,
                  marginBottom: 10,
                  borderBottomWidth: 1,
                  borderBottomColor: PALETTE.grey[200],
                },
              ]}
            >
              <PillBadge
                label={`${t(lang, 'trimesterLabel')} ${pregData.activePregnancy.progress.trimester}`}
                tone="teal"
              />
              <Text style={styles.bold}>{t(lang, 'eddLabel')}: {formatDate(pregData.activePregnancy.eddDate)}</Text>
            </View>
            <Text style={styles.bigPregTitle}>
              {t(lang, 'weekLabel')} {pregData.activePregnancy.progress.gestationalWeek}, {t(lang, 'dayLabel')} {pregData.activePregnancy.progress.gestationalDay}
            </Text>
            <TouchableOpacity
              onPress={() => openEditPregnancy(pregData.activePregnancy)}
              accessibilityRole="button"
              style={[styles.smallBtn, { alignSelf: 'flex-start', marginBottom: 8 }]}
            >
              <Text style={styles.smallBtnTxt}>{t(lang, 'editPregnancyTitle')}</Text>
            </TouchableOpacity>
            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${pregData.activePregnancy.progress.progressPercent}%` }]} />
            </View>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => setSelectedWeekInfo(pregData.activePregnancy.progress.weeklyInfo)}
              accessibilityRole="button"
              style={styles.babySizeRow}
            >
              <BabySizeIllustration
                comparison={pregData.activePregnancy.progress.weeklyInfo.babySizeComparison}
                size={96}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.muted}>
                  {t(lang, 'babySizeGuide')}: {pregData.activePregnancy.progress.weeklyInfo.babySizeComparison} • {pregData.activePregnancy.progress.weeklyInfo.summary}
                </Text>
                <Text style={[styles.bold, { marginTop: 6 }]}>
                  {t(lang, 'milestonePrefix')}: {pregData.activePregnancy.progress.weeklyInfo.milestone}
                </Text>
              </View>
            </TouchableOpacity>
          </Card>
          <Footnote text={t(lang, 'pregDisclaimerShort')} />

          {/* Past the due date: ask whether to close it, so the app does not stay in Pregnancy Mode */}
          {isPastDueDate(pregData.activePregnancy.eddDate) ? (
            <Card>
              <Text style={styles.bold}>{t(lang, 'pastDueTitle')}</Text>
              <Text style={[styles.muted, { marginTop: 4 }]}>{t(lang, 'pastDueBody')}</Text>
              <PrimaryButton
                label={t(lang, 'endPregnancyBtn')}
                onPress={() => onEndPregnancy(pregData.activePregnancy.id)}
                style={{ marginTop: 10 }}
              />
            </Card>
          ) : null}

          {/* Visual 40-Week Pregnancy Timeline */}
          <Card>
            <SectionTitle title={t(lang, 'weeklyTimelineTitle')} subtitle={t(lang, 'weeklyTimelineSub')} />
            <ScrollView ref={timelineRef} horizontal showsHorizontalScrollIndicator={false}>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {(pregData.activePregnancy.progress.weeklyTimeline || []).map((wt: any) => {
                  const isReached = pregData.activePregnancy.progress.gestationalWeek >= wt.week;
                  const isCurrentStage = pregData.activePregnancy.progress.weeklyInfo?.week === wt.week;
                  return (
                    <TouchableOpacity
                      key={wt.week}
                      onLayout={
                        isCurrentStage
                          ? (e) => {
                              if (scrolledToWeek.current) return;
                              scrolledToWeek.current = true;
                              timelineRef.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 16), animated: false });
                            }
                          : undefined
                      }
                      activeOpacity={0.8}
                      onPress={() => setSelectedWeekInfo(wt)}
                      accessibilityRole="button"
                      style={[
                        styles.weekPillCard,
                        isReached && { borderWidth: 1.5, borderColor: COLORS.aquaBorder },
                        isCurrentStage && { borderWidth: 1.5, borderColor: COLORS.deepTeal },
                      ]}
                    >
                      {/* Full-width cover image on top, details below */}
                      <BabySizeIllustration
                        comparison={wt.babySizeComparison}
                        size={112}
                        bgColor="#FFF8F5"
                        banner
                        bannerRadius={RADII.md - 1}
                      />
                      <View style={styles.weekCardBody}>
                        <View style={{ alignSelf: 'flex-start' }}>
                          <PillBadge label={`${t(lang, 'weekLabel')} ${wt.week} • T${wt.trimester}`} tone="teal" />
                        </View>
                        <Text style={[styles.bold, { marginTop: 6 }]}>{wt.babySizeComparison}</Text>
                        <Text style={styles.muted}>{wt.milestone}</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </Card>

          {/* Separate Pregnancy Care Log Cards & Sub-Pages */}
          <SummaryLinkCard
            title={t(lang, 'pregnancyMilestonesTitle')}
            subtitle={t(lang, 'milestonesSub')}
            imageSource={ILLUSTRATIONS.pregnancy}
            count={(pregData.activePregnancy.milestones || []).length}
            onPress={() => setSubPage('milestones')}
          />
          <SummaryLinkCard
            title={t(lang, 'ultrasoundScansTitle')}
            subtitle={t(lang, 'scansSub')}
            imageSource={ILLUSTRATIONS.pregLogs}
            count={(pregData.activePregnancy.ultrasoundRecords || []).length}
            onPress={() => setSubPage('scans')}
          />
        </>
      ) : (
        /* Empty State: Focused 1-card setup when no pregnancy is active yet */
        <Card>
          <SectionTitle
            title={t(lang, 'activatePregnancyMode')}
            subtitle={t(lang, 'activatePregSub')}
            left={<Image source={ILLUSTRATIONS.pregnancy} style={[styles.heroIllus, { width: 44, height: 44, borderRadius: 13 }]} resizeMode="cover" />}
          />
          <StartPregnancyFields lang={lang} logs={logs} />
          <PrimaryButton label={t(lang, 'activatePregnancyMode')} onPress={activatePregnancyMode} />
        </Card>
      )}

      {/* Global Mother's Health Record (accessible anytime, inside or outside pregnancy) */}
      <SummaryLinkCard
        title={t(lang, 'motherHealthTitle')}
        subtitle={t(lang, 'globalHealthSub')}
        imageSource={ILLUSTRATIONS.pregHistory}
        count={totalHealthCount}
        onPress={() => setSubPage('motherHealth')}
      />

      {(pregData?.history || []).length > 0 || pregData?.activePregnancy ? (
        <SummaryLinkCard
          title={t(lang, 'pregnancyHistoryTitle')}
          subtitle={t(lang, 'pregHistorySub')}
          imageSource={ILLUSTRATIONS.pregHistory}
          count={(pregData?.history || []).length}
          onPress={() => setSubPage('pregHistory')}
        />
      ) : null}

      <JourneyMedicinesCard
        medicines={medicines}
        contexts={['pregnancy']}
        title={t(lang, 'pregMedRemindersTitle')}
        onPress={() => setSubPage('medicines')}
      />
    </>
  );
}
