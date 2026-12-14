import React from 'react';
import {
  Card,
  HeaderActionButton,
  ILLUSTRATIONS,
  InfoNotice,
  SectionTitle,
  SegmentedTabs,
  SummaryLinkCard,
} from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import type { ChildSubPage } from '../utils';
import { WhoGrowthChart } from './WhoGrowthChart';

export function GrowthTabSection({
  lang,
  selectedChild,
  growthData,
  growthChartMode,
  setGrowthChartMode,
  chartWidth,
  setChartWidth,
  setGrowthOpen,
  setSubPage,
}: {
  lang: Language;
  selectedChild: any;
  growthData: any;
  growthChartMode: 'weight' | 'height';
  setGrowthChartMode: (next: 'weight' | 'height') => void;
  chartWidth: number;
  setChartWidth: (w: number) => void;
  setGrowthOpen: (open: boolean) => void;
  setSubPage: (next: ChildSubPage) => void;
}) {
  return (
    <>
      <InfoNotice text={t(lang, 'growthDisclaimer')} tone="info" />
      <Card>
        <SectionTitle
          title={t(lang, 'growthTracking')}
          subtitle={t(lang, 'growthShortSub')}
          right={
            <HeaderActionButton
              label={`+ ${t(lang, 'add')}`}
              onPress={() => setGrowthOpen(true)}
            />
          }
        />
        <SegmentedTabs
          value={growthChartMode}
          onChange={(v) => setGrowthChartMode(v as 'weight' | 'height')}
          style={{ marginBottom: 8 }}
          options={[
            { value: 'weight', label: t(lang, 'weightChartTab') },
            { value: 'height', label: t(lang, 'heightChartTab') },
          ]}
        />
        <WhoGrowthChart
          mode={growthChartMode}
          growthData={growthData}
          selectedChild={selectedChild}
          chartWidth={chartWidth}
          setChartWidth={setChartWidth}
        />
      </Card>

      <SummaryLinkCard
        title={t(lang, 'growthRecordsTitle')}
        subtitle={t(lang, 'growthShortSub')}
        imageSource={ILLUSTRATIONS.childGrowth}
        count={(growthData?.records || []).length}
        onPress={() => setSubPage('growthRecords')}
      />
      <SummaryLinkCard
        title={t(lang, 'devMilestonesTitle')}
        subtitle={t(lang, 'devMilestonesSub')}
        imageSource={ILLUSTRATIONS.devMilestones}
        count={(growthData?.developmentalMilestonesInfo || []).length}
        onPress={() => setSubPage('devMilestones')}
      />
    </>
  );
}
