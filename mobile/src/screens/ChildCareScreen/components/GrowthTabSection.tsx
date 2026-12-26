import React from 'react';
import {
  Card,
  HeaderActionButton,
  ILLUSTRATIONS,
  Footnote,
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
  onAddGrowth,
  setSubPage,
}: {
  lang: Language;
  selectedChild: any;
  growthData: any;
  growthChartMode: 'weight' | 'height';
  setGrowthChartMode: (next: 'weight' | 'height') => void;
  chartWidth: number;
  setChartWidth: (w: number) => void;
  onAddGrowth: () => void;
  setSubPage: (next: ChildSubPage) => void;
}) {
  return (
    <>
      <Card>
        <SectionTitle
          title={t(lang, 'growthTracking')}
          subtitle={t(lang, 'growthShortSub')}
          right={
            <HeaderActionButton
              label={`+ ${t(lang, 'add')}`}
              onPress={onAddGrowth}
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
      <Footnote text={t(lang, 'growthDisclaimerShort')} />

      <SummaryLinkCard
        title={t(lang, 'growthRecordsTitle')}
        subtitle={t(lang, 'growthRecordsSub')}
        imageSource={ILLUSTRATIONS.childGrowth}
        count={(growthData?.records || []).length}
        onPress={() => setSubPage('growthRecords')}
      />
      <SummaryLinkCard
        // Same words as the page's breadcrumb, short enough to fit after the child's name
        title={t(lang, 'bcDevMilestones')}
        subtitle={t(lang, 'devMilestonesSub')}
        imageSource={ILLUSTRATIONS.devMilestones}
        count={(growthData?.developmentalMilestonesInfo || []).length}
        onPress={() => setSubPage('devMilestones')}
      />
    </>
  );
}
