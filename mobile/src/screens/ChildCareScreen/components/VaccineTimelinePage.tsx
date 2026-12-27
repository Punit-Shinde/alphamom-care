import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import {
  Card,
  EmptyState,
  ILLUSTRATIONS,
  InfoNotice,
  PillBadge,
  SubPageHeader,
} from '../../../components/CommonUI';
import { t, translateStatusLabel, type Language } from '../../../i18n/translations';
import { useDateTimePrefs } from '../../../preferences/dateTimePrefs';
import { COLORS, RECORD_DIVIDER } from '../../../theme';
import { currentMonthFirst } from '../../../utils/listOrder';
import { styles } from '../styles';
import { childCrumbs, filterList, type ChildSubPage, type VaccineStatusFilter } from '../utils';
import { StatusFilterChips } from './StatusFilterChips';
import { statusIcon } from '../../../utils/appIcons';

/** "2026-12" as "December 2026" in the app's language; year first when dates are shown year first. */
function monthHeading(ym: string, lang: Language, yearFirst: boolean): string {
  const [y, m] = ym.split('-').map(Number);
  let month = ym;
  try {
    const loc = lang === 'hi' ? 'hi-IN' : lang === 'mr' ? 'mr-IN' : 'en-US';
    month = new Intl.DateTimeFormat(loc, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)));
  } catch {
    return ym;
  }
  return yearFirst ? `${y} ${month}` : `${month} ${y}`;
}

export function VaccineTimelinePage({
  lang,
  childName,
  vaxData,
  statusFilter,
  setStatusFilter,
  setSubPage,
}: {
  lang: Language;
  childName?: string;
  vaxData: any;
  statusFilter: VaccineStatusFilter;
  setStatusFilter: (next: VaccineStatusFilter) => void;
  setSubPage: (next: ChildSubPage) => void;
}) {
  const { formatDate, dateFormat } = useDateTimePrefs();
  const gov = filterList(vaxData?.governmentSchedule || [], statusFilter).map((v: any) => ({ ...v, groupLabel: t(lang, 'badgeGovNis') }));
  const custom = filterList(vaxData?.customVaccines || [], statusFilter).map((v: any) => ({ ...v, groupLabel: t(lang, 'badgeCustom') }));
  const combined = [...gov, ...custom].sort((a, b) => a.recommendedDate.localeCompare(b.recommendedDate));

  const byMonth = new Map<string, any[]>();
  for (const item of combined) {
    const ym = item.recommendedDate.slice(0, 7);
    if (!byMonth.has(ym)) byMonth.set(ym, []);
    byMonth.get(ym)!.push(item);
  }

  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={childCrumbs(t(lang, 'nav_children'), childName, t(lang, 'childVaxTimelineTitle'), () => setSubPage('root'))}
        subtitle={t(lang, 'timelineShortSub')}
        belowHeader={<StatusFilterChips lang={lang} statusFilter={statusFilter} setStatusFilter={setStatusFilter} />}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        <InfoNotice text={t(lang, 'vaxTimelineInfo')} tone="info" />
        {combined.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.vaccineTimeline} title={t(lang, 'childVaxTimelineTitle')} description={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          currentMonthFirst(Array.from(byMonth.entries())).map(([ym, items]) => (
            <View key={ym} style={[styles.subPageItemCard, { marginBottom: 12 }]}>
              <Text style={[styles.bold, { color: COLORS.deepTeal, marginBottom: 8 }]}>
                {monthHeading(ym, lang, dateFormat === 'YYYY-MM-DD')}
              </Text>
              <View style={RECORD_DIVIDER} />
              {items.map((v: any) => (
                <View key={v.id} style={styles.vaxCard}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.bold, { flexShrink: 1, flexGrow: 1 }]}>{v.vaccineName}</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                      <PillBadge label={v.groupLabel} tone={v.sourceType === 'government' ? 'teal' : 'peach'} />
                      {v.isCatchUp ? <PillBadge label={t(lang, 'badgeCatchUp')} tone="warning" /> : null}
                      <PillBadge
                        icon={statusIcon(v.status)}
                        label={translateStatusLabel(lang, v.status)}
                        tone={v.status === 'completed' ? 'success' : v.status === 'missed' ? 'danger' : 'teal'}
                      />
                    </View>
                  </View>
                  <Text style={styles.meta}>
                    {t(lang, 'dueWord')}: {formatDate(v.recommendedDate)} ({v.recommendedAgeLabel})
                    {v.actualDate ? ` • ${t(lang, 'givenWord')}: ${formatDate(v.actualDate)}` : ''}
                  </Text>
                </View>
              ))}
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}
