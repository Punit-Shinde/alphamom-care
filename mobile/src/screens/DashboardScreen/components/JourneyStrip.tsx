import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { childOwner, doseOwner } from '../../../utils/doseDisplay';
import { SlideHeader, SlideLink, SlideOwner } from './HeroSlide';
import { getWeeklyDevelopment } from '@shared/content/weeklyDevelopmentI18n';
import { gestationalAgeOf, t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import type { MainTab } from '../DashboardScreen';
import { styles } from '../styles';
import type { PhaseProfile } from '@shared/phaseProfile';

type StripKind = 'pregnancy' | 'ivf' | 'iui' | 'periods' | 'child';

/** The strip of her stage: pregnancy, her IVF / IUI treatment, her periods, or her child. */
function stripKind(profile: PhaseProfile): StripKind {
  if (profile.stage === 'pregnancy') return 'pregnancy';
  if (profile.middleView === 'treatment') return profile.method === 'iui' ? 'iui' : 'ivf';
  if (profile.middleView === 'periods') return 'periods';
  return 'child';
}

export function renderJourneyStrip({
  lang,
  data,
  user,
  profile,
  formatDate,
  onNavigateTab,
}: {
  lang: Language;
  data: any;
  user: any;
  profile: PhaseProfile;
  formatDate: (value: string | null | undefined) => string;
  onNavigateTab: (tab: MainTab) => void;
}) {
  const kind = stripKind(profile);
  if (!data) return null;
  const mother = doseOwner(lang, {});
  const aqua = { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder };
  const cream = { backgroundColor: COLORS.cream, borderColor: COLORS.peach };
  const headers = {
    child: 'journey_child_care',
    pregnancy: 'tab_pregnancy',
    periods: data.fertilitySummary ? 'fertilityEstimateTitle' : 'sub_fertility',
    ivf: 'journey_ivf',
    iui: 'journey_iui',
  } as const;
  const slide = (tab: MainTab, title: string, details: string[], owner = mother, tint = aqua) => (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={() => onNavigateTab(tab)}
      accessibilityRole="button"
      style={[styles.attSlide, tint]}
    >
      <SlideHeader
        icon={kind === 'pregnancy' ? 'pregnancy' : kind === 'child' ? 'person_child' : 'sched_week'}
        title={t(lang, headers[kind])}
        color={kind === 'pregnancy' ? COLORS.pinkDeep : COLORS.deepTeal}
      >
        <SlideOwner lang={lang} owner={owner} motherName={user?.fullName} />
      </SlideHeader>
      <View style={styles.slideBody}>
        <Text style={styles.journeyTitle}>{title}</Text>
        {details.filter(Boolean).map((line, index) => (
          <Text key={index} style={styles.journeySub}>{line}</Text>
        ))}
      </View>
      <SlideLink label={t(lang, 'viewDetails')} />
    </TouchableOpacity>
  );

  const pregnancy = data.pregnancySummary;
  if (kind === 'pregnancy' && pregnancy) {
    const info = getWeeklyDevelopment(Number(pregnancy.gestationalWeek) || 1, lang);
    const title = gestationalAgeOf(lang, pregnancy) + ' \u2022 ' + t(lang, 'eddLabel') + ': ' + formatDate(pregnancy.eddDate);
    return slide('pregnancy', title, [info.babySizeComparison + ' \u2014 ' + info.summary], mother, { backgroundColor: '#FFF5F7', borderColor: COLORS.lightPink });
  }

  const ivf = data.ivfSummary;
  if (kind === 'ivf' && ivf) {
    const dates = [
      ivf.start_date ? t(lang, 'startDate') + ': ' + formatDate(ivf.start_date) : '',
      !ivf.start_date && ivf.embryo_transfer_date ? t(lang, 'embryoTransferDate') + ': ' + formatDate(ivf.embryo_transfer_date) : '',
      ivf.beta_hcg_date ? t(lang, 'betaHcgReminder') + ': ' + formatDate(ivf.beta_hcg_date) : '',
    ].filter(Boolean);
    const [title, ...details] = [ivf.clinic_name, ...dates].filter(Boolean);
    return slide('pregnancy', title || t(lang, 'ivfHistoryTitle'), details.length ? details : [t(lang, 'ivfHistorySub')]);
  }

  const iui = data.iuiSummary;
  if (kind === 'iui' && iui) {
    const procedure = iui.iui_procedure_date ? formatDate(iui.iui_procedure_date) : t(lang, 'pendingLabel');
    return slide('pregnancy', t(lang, 'iuiProcedureDate') + ': ' + procedure,
      iui.start_date ? [t(lang, 'startDate') + ': ' + formatDate(iui.start_date)] : []);
  }

  const cs = data.childSummary;
  if (kind === 'child' && cs) {
    if (!cs.childrenCount) return slide('children', t(lang, 'addChildStripHint'), [], childOwner());
    const next = data.upcomingVaccinations?.find((v: any) =>
      v.vaccineName === cs.nextVaccineName && v.recommendedDate === cs.nextVaccineDate);
    if (cs.nextVaccineName && cs.nextVaccineDate) {
      const name = next?.childName || (cs.childrenCount === 1 ? cs.childName : undefined);
      return slide('children', t(lang, 'nextVaccineLabel') + ': ' + cs.nextVaccineName,
        [formatDate(cs.nextVaccineDate)], childOwner(next?.childId, name));
    }
    return slide('children', t(lang, 'childCareStripSub'), [], childOwner(null, cs.childName));
  }

  const fertility = data.fertilitySummary;
  if (kind === 'periods' && fertility) {
    return slide('fertility', t(lang, 'estimatedFertileWindow'), [
      formatDate(fertility.estimatedFertileWindowStart) + ' \u2192 ' + formatDate(fertility.estimatedFertileWindowEnd),
      t(lang, 'estimatedOvulation') + ': ' + formatDate(fertility.estimatedOvulationDate),
      fertility.expectedNextPeriodDate ? t(lang, 'expectedNextPeriod') + ': ' + formatDate(fertility.expectedNextPeriodDate) : '',
    ], mother, cream);
  }

  if (kind === 'child') return null;
  const transfer = (data.activeJourney || user?.activeJourney) === 'embryo_transfer';
  const prompt = {
    periods: 'addPeriodStripHint',
    pregnancy: 'addPregStripHint',
    ivf: 'addIvfStripHint',
    iui: 'addIuiStripHint',
  } as const;
  return slide(kind === 'periods' ? 'fertility' : 'pregnancy', t(lang, prompt[kind]),
    kind === 'ivf' && transfer ? [t(lang, 'sub_transfer')] : [], mother, cream);
}
