import React from 'react';
import { Text, View } from 'react-native';
import { DialogHeader, FormModal, PrimaryButton } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { styles } from '../styles';

export function OverviewExplainModal({
  lang,
  overviewExplain,
  setOverviewExplain,
  avgCycleLength,
  periodCount,
  irregular,
  onOpenPeriodHistory,
  onEditPattern,
}: {
  lang: Language;
  overviewExplain: 'avgCycle' | 'entries' | 'pattern' | null;
  setOverviewExplain: (value: 'avgCycle' | 'entries' | 'pattern' | null) => void;
  avgCycleLength: number;
  periodCount: number;
  irregular: boolean;
  onOpenPeriodHistory: () => void;
  onEditPattern: () => void;
}) {
  return (
    <FormModal
      visible={Boolean(overviewExplain)}
      onRequestClose={() => setOverviewExplain(null)}
      header={
        <DialogHeader
          title={
            overviewExplain === 'avgCycle'
              ? t(lang, 'avgCycleShort')
              : overviewExplain === 'entries'
                ? t(lang, 'loggedShort')
                : t(lang, 'cyclePatternShort')
          }
          subtitle={t(lang, 'whatThisMeansTitle')}
        />
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {overviewExplain === 'entries' ? (
            <PrimaryButton
              label={t(lang, 'periodHistoryTitle')}
              tone="outline"
              onPress={() => {
                setOverviewExplain(null);
                onOpenPeriodHistory();
              }}
              style={{ flex: 1 }}
            />
          ) : (
            <PrimaryButton
              label={t(lang, 'editPattern')}
              tone="outline"
              onPress={() => {
                setOverviewExplain(null);
                onEditPattern();
              }}
              style={{ flex: 1 }}
            />
          )}
          <PrimaryButton label={t(lang, 'close')} tone="cancel" onPress={() => setOverviewExplain(null)} style={{ flex: 1 }} />
        </View>
      }
    >
      {overviewExplain === 'avgCycle' ? (
        <View style={styles.explainBox}>
          <Text style={styles.bold}>
            {avgCycleLength} {t(lang, 'daysShort')}
          </Text>
          <Text style={styles.explainBody}>
            Average cycle length measures the number of days from the start of one period (Day 1) to the day before your next period begins. Most typical cycles fall between 21 and 35 days (default 28 days until 2+ cycles are logged).
          </Text>
          <Text style={styles.explainBody}>
            AlphaMom Care uses your average cycle length to estimate your upcoming period start date, fertile window, and ovulation day.
          </Text>
        </View>
      ) : null}
      {overviewExplain === 'entries' ? (
        <View style={styles.explainBox}>
          <Text style={styles.bold}>
            {periodCount} {t(lang, 'loggedWord')}
          </Text>
          <Text style={styles.explainBody}>
            This counts the total period cycles you have saved in the tracker. Logging at least 2 or more full cycles helps compute your true personal cycle length instead of relying solely on the 28-day default.
          </Text>
          <Text style={styles.explainBody}>
            Tap any entry in Logged Period History to update dates or notes as your cycle changes.
          </Text>
        </View>
      ) : null}
      {overviewExplain === 'pattern' ? (
        <View style={styles.explainBox}>
          <Text style={styles.bold}>
            {irregular ? t(lang, 'irregularCyclesLabel') : t(lang, 'regularCycles')}
          </Text>
          <Text style={styles.explainBody}>
            Regular cycles follow a consistent length each month, making estimated ovulation and fertile windows steadier. Irregular cycles vary noticeably from month to month (common with PCOS, stress, or postpartum recovery), so calendar estimates should be treated as broad guides only and confirmed with your doctor.
          </Text>
        </View>
      ) : null}
    </FormModal>
  );
}
