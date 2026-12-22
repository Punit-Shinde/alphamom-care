import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { getWeeklyDevelopment } from '@shared/content/weeklyDevelopmentI18n';
import { t, type Language } from '../../../i18n/translations';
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

export function JourneyStrip({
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
  if (kind === 'pregnancy' && data?.pregnancySummary) {
    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onNavigateTab('pregnancy')}
        accessibilityRole="button"
        style={[styles.journeyStrip, { backgroundColor: '#FFF5F7', borderColor: COLORS.lightPink }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.journeyTitle}>
            {t(lang, 'weekLabel')} {data.pregnancySummary.gestationalWeek}, {t(lang, 'dayLabel')} {data.pregnancySummary.gestationalDay} • {t(lang, 'eddLabel')}: {formatDate(data.pregnancySummary.eddDate)}
          </Text>
          <Text style={styles.journeySub} numberOfLines={2}>
            {(() => {
              // Week guide in the app language (the summary's weeklyInfo is English only)
              const info = getWeeklyDevelopment(Number(data.pregnancySummary.gestationalWeek) || 1, lang);
              return `${info.babySizeComparison} — ${info.summary}`;
            })()}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={COLORS.pinkDeep} />
      </TouchableOpacity>
    );
  }

  if (kind === 'ivf' && data?.ivfSummary) {
    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onNavigateTab('pregnancy')}
        accessibilityRole="button"
        style={[styles.journeyStrip, { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.journeyTitle}>
            {/* No clinic: no stand-in word ("Pending" read as the cycle's status) */}
            {t(lang, 'sub_ivf')}
            {data.ivfSummary.clinic_name ? ` • ${data.ivfSummary.clinic_name}` : ''}
          </Text>
          <Text style={styles.journeySub}>
            {[
              data.ivfSummary.start_date ? `${t(lang, 'startDate')}: ${formatDate(data.ivfSummary.start_date)}` : '',
              !data.ivfSummary.start_date && data.ivfSummary.embryo_transfer_date
                ? `${t(lang, 'embryoTransferDate')}: ${formatDate(data.ivfSummary.embryo_transfer_date)}`
                : '',
              data.ivfSummary.beta_hcg_date ? `${t(lang, 'betaHcgReminder')}: ${formatDate(data.ivfSummary.beta_hcg_date)}` : '',
            ]
              .filter(Boolean)
              .join(' • ') || t(lang, 'ivfHistorySub')}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
      </TouchableOpacity>
    );
  }

  if (kind === 'iui' && data?.iuiSummary) {
    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onNavigateTab('pregnancy')}
        accessibilityRole="button"
        style={[styles.journeyStrip, { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.journeyTitle}>
            {t(lang, 'sub_iui')} •{' '}
            {data.iuiSummary.start_date
              ? `${t(lang, 'startDate')}: ${formatDate(data.iuiSummary.start_date)}`
              : `${t(lang, 'iuiProcedureDate')}: ${formatDate(data.iuiSummary.iui_procedure_date)}`}
          </Text>
          <Text style={styles.journeySub}>
            {t(lang, 'iuiProcedureDate')}: {data.iuiSummary.iui_procedure_date ? formatDate(data.iuiSummary.iui_procedure_date) : t(lang, 'pendingLabel')}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
      </TouchableOpacity>
    );
  }

  if (kind === 'child' && data?.childSummary) {
    const cs = data.childSummary;
    const hasChildren = Number(cs.childrenCount || 0) > 0;
    const titleText = hasChildren
      ? `${cs.childName}${cs.childrenCount > 1 ? ` (+${cs.childrenCount - 1})` : ''}`
      : t(lang, 'journey_child_care');
    const subText = !hasChildren
      ? t(lang, 'addChildStripHint')
      : cs.nextVaccineName && cs.nextVaccineDate
        ? `${t(lang, 'nextVaccineLabel')}: ${cs.nextVaccineName} (${formatDate(cs.nextVaccineDate)})`
        : t(lang, 'childCareStripSub');
    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onNavigateTab('children')}
        accessibilityRole="button"
        style={[styles.journeyStrip, { backgroundColor: COLORS.softAqua, borderColor: COLORS.aquaBorder }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.journeyTitle}>{titleText}</Text>
          <Text style={styles.journeySub}>{subText}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
      </TouchableOpacity>
    );
  }

  if (kind === 'periods' && data?.fertilitySummary) {
    return (
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={() => onNavigateTab('fertility')}
        accessibilityRole="button"
        style={[styles.journeyStrip, { backgroundColor: COLORS.cream, borderColor: COLORS.peach }]}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.journeyTitle}>
            {t(lang, 'estimatedFertileWindow')}: {formatDate(data.fertilitySummary.estimatedFertileWindowStart)} → {formatDate(data.fertilitySummary.estimatedFertileWindowEnd)}
          </Text>
          <Text style={styles.journeySub}>
            {t(lang, 'estimatedOvulation')}: {formatDate(data.fertilitySummary.estimatedOvulationDate)}
            {data.fertilitySummary.expectedNextPeriodDate
              ? ` • ${t(lang, 'expectedNextPeriod')}: ${formatDate(data.fertilitySummary.expectedNextPeriodDate)}`
              : ''}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
      </TouchableOpacity>
    );
  }

  if (data) {
    const journey = data.activeJourney || user?.activeJourney;
    const stage =
      kind === 'pregnancy'
        ? 'pregnancy'
        : kind === 'ivf'
          ? journey === 'embryo_transfer'
            ? 'embryo_transfer'
            : 'ivf'
          : kind === 'iui'
            ? 'iui'
            : kind === 'periods'
              ? 'planning'
              : 'child_care';
    const emptyPromptMap: Record<string, { titleKey: any; subKey: any; tab: MainTab }> = {
      ivf: { titleKey: 'sub_ivf', subKey: 'addIvfStripHint', tab: 'pregnancy' },
      embryo_transfer: { titleKey: 'sub_transfer', subKey: 'addIvfStripHint', tab: 'pregnancy' },
      iui: { titleKey: 'sub_iui', subKey: 'addIuiStripHint', tab: 'pregnancy' },
      pregnancy: { titleKey: 'sub_pregnancy', subKey: 'addPregStripHint', tab: 'pregnancy' },
      planning: { titleKey: 'sub_fertility', subKey: 'addPeriodStripHint', tab: 'fertility' },
    };
    const promptCfg = emptyPromptMap[stage];
    if (promptCfg) {
      return (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => onNavigateTab(promptCfg.tab)}
          accessibilityRole="button"
          style={[styles.journeyStrip, { backgroundColor: COLORS.cream, borderColor: COLORS.peach }]}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.journeyTitle}>{t(lang, promptCfg.titleKey)}</Text>
            <Text style={styles.journeySub}>{t(lang, promptCfg.subKey)}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
        </TouchableOpacity>
      );
    }
  }

  return null;
}
