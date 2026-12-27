import React, { useRef } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { ageFromDob, getTodayIstDate } from '@shared/dateUtils';
import {
  Card,
  EmptyState,
  ILLUSTRATIONS,
  PillBadge,
  SubPageHeader,
} from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS, RECORD_DIVIDER } from '../../../theme';
import { styles } from '../styles';
import { childCrumbs, type ChildSubPage } from '../utils';

/** "4–6 Months" or "2–5 Years" as a range of whole months, or null when it can't be read. */
function bandMonths(ageRange: string): [number, number] | null {
  const m = String(ageRange).match(/(\d+)\s*[–-]\s*(\d+)\s*(month|year)/i);
  if (!m) return null;
  const lo = Number(m[1]);
  const hi = Number(m[2]);
  return /year/i.test(m[3]) ? [lo * 12, hi * 12 + 11] : [lo, hi];
}

/** Index of the band the child is in now, or -1 (no date of birth, or older than every band). */
export function currentBandIndex(milestones: { ageRange: string }[], dob?: string | null): number {
  const age = dob ? ageFromDob(dob, getTodayIstDate()) : null;
  if (!age) return -1;
  return milestones.findIndex((m) => {
    const r = bandMonths(m.ageRange);
    return Boolean(r && age.months >= r[0] && age.months <= r[1]);
  });
}

export function DevMilestonesPage({
  lang,
  selectedChild,
  growthData,
  setSubPage,
}: {
  lang: Language;
  selectedChild: any;
  growthData: any;
  setSubPage: (next: ChildSubPage) => void;
}) {
  const milestones = growthData?.developmentalMilestonesInfo || [];
  const nowIdx = currentBandIndex(milestones, selectedChild?.dob);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrolled = useRef(false);
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={() => setSubPage('root')}
        breadcrumbs={childCrumbs(t(lang, 'nav_children'), selectedChild?.name, t(lang, 'bcDevMilestones'), () => setSubPage('root'))}
        subtitle={t(lang, 'devMilestonesSub')}
      />
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={styles.subPageScrollBody}
        showsVerticalScrollIndicator={false}
      >
        {milestones.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.devMilestones} title={t(lang, 'bcDevMilestones')} description={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          milestones.map((m: any, idx: number) => {
            const now = idx === nowIdx;
            return (
              <View
                key={m.ageRange ?? idx}
                testID={now ? 'milestone-now' : undefined}
                // Opens on the child's own age band; earlier and later bands stay above and below
                onLayout={
                  now
                    ? (e) => {
                        if (scrolled.current) return;
                        scrolled.current = true;
                        const y = e.nativeEvent.layout.y;
                        if (y > 0) scrollRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: false });
                      }
                    : undefined
                }
                style={[
                  styles.subPageItemCard,
                  now && { borderColor: COLORS.deepTeal, borderWidth: 2 },
                ]}
              >
                <View style={styles.rowBetween}>
                  <Text style={[styles.bold, { flex: 1 }]}>{m.ageRange}</Text>
                  {now ? <PillBadge label={t(lang, 'milestoneNowBadge')} tone="teal" /> : null}
                </View>
                <Text style={styles.meta}>{m.items.join(' • ')}</Text>
                <View style={RECORD_DIVIDER} />
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}
