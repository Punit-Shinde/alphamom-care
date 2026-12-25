import { useFields, field } from '../../../stores/useFields';
import React, { useEffect } from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  Card,
  HeaderActionButton,
  InfoNotice,
  PrimaryButton,
  SectionTitle,
  SelectDropdown,
} from '../../../components/CommonUI';
import { CycleLengthSelector } from '../../../components/PeriodMarkingsFields';
import { t, type Language } from '../../../i18n/translations';
import { COLORS, PALETTE } from '../../../theme';
import { styles } from '../styles';

export function CycleOverviewCard({
  lang,
  fertility,
  periodHistory,
  irregular,
  setIrregular,
  showSettings,
  setShowSettings,
  setOverviewExplain,
  saveCycleSettings,
}: {
  lang: Language;
  fertility: any;
  periodHistory: any[];
  irregular: boolean;
  setIrregular: (value: boolean) => void;
  showSettings: boolean;
  setShowSettings: React.Dispatch<React.SetStateAction<boolean>>;
  setOverviewExplain: (value: 'avgCycle' | 'entries' | 'pattern' | null) => void;
  saveCycleSettings: (cycleLen?: number) => void;
}) {
  const [{ editCycleLen }, { editCycleLen: setEditCycleLen }] = useFields(() => ({ editCycleLen: field<number>(fertility?.profile?.avgCycleLength || 28) }));
  useEffect(() => {
    setEditCycleLen(fertility?.profile?.avgCycleLength || 28);
  }, [fertility?.profile?.avgCycleLength, setEditCycleLen]);
  return (
    <Card>
      <SectionTitle
        title={t(lang, 'cycleOverviewTitle')}
        subtitle={t(lang, 'cycleSummarySub')}
        right={
          <HeaderActionButton
            label={showSettings ? t(lang, 'hideSettings') : t(lang, 'editPattern')}
            tone={showSettings ? 'cancel' : 'outline'}
            onPress={() => setShowSettings((s) => !s)}
          />
        }
      />
      <View style={styles.overviewGrid}>
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => setOverviewExplain('avgCycle')}
          accessibilityRole="button"
          style={[styles.overviewBox, { backgroundColor: '#FEF4F6' }]}
        >
          <Ionicons name="water" size={18} color={COLORS.pinkDeep} />
          <Text style={styles.overviewVal}>{fertility?.profile?.avgCycleLength || 28} {t(lang, 'daysShort')}</Text>
          <Text style={styles.overviewLbl}>{t(lang, 'avgCycleShort')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => setOverviewExplain('entries')}
          accessibilityRole="button"
          style={[styles.overviewBox, { backgroundColor: COLORS.softAqua }]}
        >
          <Ionicons name="calendar-outline" size={18} color={COLORS.deepTeal} />
          <Text style={styles.overviewVal}>{periodHistory.length} {t(lang, 'loggedWord')}</Text>
          <Text style={styles.overviewLbl}>{t(lang, 'loggedShort')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => setOverviewExplain('pattern')}
          accessibilityRole="button"
          style={[styles.overviewBox, { backgroundColor: PALETTE.success.lightest }]}
        >
          <Ionicons name="repeat" size={18} color={PALETTE.success.dark} />
          <Text style={styles.overviewVal}>{irregular ? t(lang, 'irregularShort') : t(lang, 'regularShort')}</Text>
          <Text style={styles.overviewLbl}>{t(lang, 'cyclePatternShort')}</Text>
        </TouchableOpacity>
      </View>

      {showSettings ? (
        <View style={styles.settingsBox}>
          <InfoNotice
            text={t(lang, 'after2CyclesNote')}
            tone="info"
          />
          <CycleLengthSelector
            lang={lang}
            value={editCycleLen}
            onChange={setEditCycleLen}
          />
          <SelectDropdown
            label={t(lang, 'irregularPeriod')}
            value={irregular ? 'irregular' : 'regular'}
            options={[
              { value: 'regular', label: t(lang, 'regularCycles') },
              { value: 'irregular', label: t(lang, 'irregularCyclesLabel') },
            ]}
            onChange={(val) => setIrregular(val === 'irregular')}
          />
          <PrimaryButton label={t(lang, 'save')} onPress={() => saveCycleSettings(editCycleLen)} />
        </View>
      ) : null}
    </Card>
  );
}
