import React from 'react';
import { ILLUSTRATIONS, SummaryLinkCard } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import type { ChildSubPage } from '../utils';

export function VaccinesTabSection({
  lang,
  vaxData,
  setSubPage,
}: {
  lang: Language;
  vaxData: any;
  setSubPage: (next: ChildSubPage) => void;
}) {
  return (
    <>
      <SummaryLinkCard
        title={t(lang, 'govScheduleHeading')}
        subtitle={t(lang, 'govScheduleShortSub')}
        imageSource={ILLUSTRATIONS.govVaccine}
        count={(vaxData?.governmentSchedule || []).length}
        onPress={() => setSubPage('govVaccines')}
      />
      <SummaryLinkCard
        title={t(lang, 'customScheduleHeading')}
        subtitle={t(lang, 'customVaxShortSub')}
        imageSource={ILLUSTRATIONS.customVaccine}
        count={(vaxData?.customVaccines || []).length}
        onPress={() => setSubPage('customVaccines')}
      />
      <SummaryLinkCard
        title={t(lang, 'chronologicalCalendarTitle')}
        subtitle={t(lang, 'timelineShortSub')}
        imageSource={ILLUSTRATIONS.vaccineTimeline}
        count={(vaxData?.governmentSchedule || []).length + (vaxData?.customVaccines || []).length}
        onPress={() => setSubPage('vaxTimeline')}
      />
    </>
  );
}
