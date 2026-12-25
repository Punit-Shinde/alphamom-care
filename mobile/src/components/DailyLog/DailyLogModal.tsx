import { useFields, field } from '../../stores/useFields';
import React, { useEffect, useRef } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ai } from '../../ai/i18n';
import { apiRequest } from '../../api/client';
import { DialogHeader, FormModal, IconLabel, InfoNotice, PrimaryButton } from '../CommonUI';
import type { AppIconName } from '../../utils/appIcons';
import { t, type Language } from '../../i18n/translations';
import { COLORS, FONT_FAMILY } from '../../theme';
import type { PregnancyTestResult } from '@shared/phaseProfile';
import { usePhaseProfile } from '../../state/useActiveMode';
import { askSwitchToPregnancy, pregnancyTestPlacement } from './pregnancyTest';

type Vals = { sleepHours: number; waterGlasses: number; kickCount: number };
const EMPTY: Vals = { sleepHours: 0, waterGlasses: 0, kickCount: 0 };

export function Stepper({
  label,
  icon,
  value,
  step,
  max,
  onChange,
}: {
  label: string;
  /** Shown before the label (water, sleep, kicks), from the app's icon list */
  icon?: AppIconName;
  value: number;
  step: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <View style={styles.row}>
      {icon ? <IconLabel icon={icon} size={20} label={label} textStyle={styles.label} /> : <Text style={styles.label}>{label}</Text>}
      <View style={styles.ctrl}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${label} -`}
          onPress={() => onChange(Math.max(0, value - step))}
          style={styles.btn}
        >
          <Ionicons name="remove" size={18} color={COLORS.deepTeal} />
        </TouchableOpacity>
        <Text style={styles.val}>{value}</Text>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${label} +`}
          onPress={() => onChange(Math.min(max, value + step))}
          style={styles.btn}
        >
          <Ionicons name="add" size={18} color={COLORS.deepTeal} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

/** Sleep, water and (in pregnancy) baby kicks for one day, opened from the calendar's + Log. */
export function DailyLogModal({
  visible,
  date,
  dateLabel,
  lang,
  showKicks,
  onClose,
  onSaved,
}: {
  visible: boolean;
  date: string;
  dateLabel: string;
  lang: Language;
  showKicks: boolean;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const [{ vals }, { vals: setVals }] = useFields(() => ({ vals: field<Vals>(EMPTY) }));
  /** Home pregnancy test: prominent when trying naturally, under "More" when tracking periods */
  const profile = usePhaseProfile();
  const testPlacement = pregnancyTestPlacement(profile);
  const [{ pregTest, savedTest, moreOpen, saving, error }, {
    pregTest: setPregTest,
    savedTest: setSavedTest,
    moreOpen: setMoreOpen,
    saving: setSaving,
    error: setError,
  }] = useFields(() => ({
    pregTest: field<PregnancyTestResult | null>(null),
    savedTest: field<PregnancyTestResult | null>(null),
    moreOpen: false,
    saving: false,
    error: '',
  }));
  /** The day's saved values are in. Save waits for this, so a failed load never saves zeros over them. */
  const [{ loadedDate }, { loadedDate: setLoadedDate }] = useFields(() => ({ loadedDate: '' }));
  const loaded = loadedDate === date;
  /** The user already changed a value: a late load must not undo it */
  const touched = useRef(false);
  const change = (patch: Partial<Vals>) => {
    touched.current = true;
    setVals((p) => ({ ...p, ...patch }));
  };

  // Load what was already logged for this day
  useEffect(() => {
    if (!visible) return;
    let live = true;
    touched.current = false;
    apiRequest<{ log: any | null }>(`/daily-logs/${date}`)
      .then((res) => {
        if (!live) return;
        setError('');
        setLoadedDate(date);
        const test = res.log?.pregnancyTest === 'positive' || res.log?.pregnancyTest === 'negative' ? res.log.pregnancyTest : null;
        setSavedTest(test);
        if (touched.current) return;
        setPregTest(test);
        // A test already logged on this day is shown, not hidden under "More"
        setMoreOpen(Boolean(test));
        setVals(
          res.log
            ? {
                sleepHours: Number(res.log.sleepHours) || 0,
                waterGlasses: Number(res.log.waterGlasses) || 0,
                kickCount: Number(res.log.kickCount) || 0,
              }
            : EMPTY
        );
      })
      .catch((e) => {
        if (!live) return;
        // Keep Save off: saving now could replace the day's real values with zeros
        setLoadedDate('');
        setError(t(lang, 'errLoadDay'));
      });
    return () => {
      live = false;
    };
  }, [visible, date, lang, setError, setLoadedDate, setSavedTest, setPregTest, setMoreOpen, setVals]);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const body: Partial<Vals> & { pregnancyTest?: PregnancyTestResult | null } = {
        sleepHours: vals.sleepHours,
        waterGlasses: vals.waterGlasses,
      };
      if (showKicks) body.kickCount = vals.kickCount;
      // Only sent where the field shows, so a hidden one never clears what was logged
      if (testPlacement !== 'hidden' && pregTest !== savedTest) body.pregnancyTest = pregTest;
      await apiRequest(`/daily-logs/${date}`, { method: 'PUT', body });
      onSaved?.();
      onClose();
      // A new positive test: offer Pregnancy mode (No keeps just the log)
      if (testPlacement !== 'hidden' && pregTest === 'positive' && savedTest !== 'positive') askSwitchToPregnancy(lang);
    } catch (e: any) {
      setError(e?.message || t(lang, 'errSaveEntry'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormModal
      visible={visible}
      onRequestClose={onClose}
      header={<DialogHeader title={t(lang, 'dailyLogTitle')} subtitle={dateLabel} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={onClose} style={{ flex: 1 }} />
          <PrimaryButton label={t(lang, 'save')} onPress={save} disabled={!loaded || saving} style={{ flex: 1 }} />
        </View>
      }
    >
      {error ? <InfoNotice text={error} tone="error" /> : null}
      {testPlacement === 'prominent' ? (
        <PregnancyTestField lang={lang} value={pregTest} onChange={(v) => { touched.current = true; setPregTest(v); }} />
      ) : null}
      <Stepper
        label={ai(lang, 'sleepWord')}
        icon="sleep"
        value={vals.sleepHours}
        step={0.5}
        max={24}
        onChange={(v) => change({ sleepHours: v })}
      />
      <Stepper
        label={ai(lang, 'waterWord')}
        icon="water"
        value={vals.waterGlasses}
        step={1}
        max={40}
        onChange={(v) => change({ waterGlasses: v })}
      />
      {testPlacement === 'more' ? (
        <>
          <TouchableOpacity
            onPress={() => setMoreOpen((o) => !o)}
            accessibilityRole="button"
            accessibilityState={{ expanded: moreOpen }}
            style={styles.moreBtn}
          >
            <Ionicons name={moreOpen ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.deepTeal} />
            <Text style={styles.moreTxt}>{t(lang, moreOpen ? 'tr_lessFields' : 'tr_moreFields')}</Text>
          </TouchableOpacity>
          {moreOpen ? (
            <PregnancyTestField lang={lang} value={pregTest} onChange={(v) => { touched.current = true; setPregTest(v); }} />
          ) : null}
        </>
      ) : null}
      {showKicks ? (
        <>
          <Stepper
            label={ai(lang, 'kicksWord')}
            icon="kicks"
            value={vals.kickCount}
            step={1}
            max={200}
            onChange={(v) => change({ kickCount: v })}
          />
          <Text style={styles.hint}>{ai(lang, 'kicksHint')}</Text>
        </>
      ) : null}
    </FormModal>
  );
}

/** "Pregnancy test: Positive / Negative"; tapping the chosen one again clears it. */
function PregnancyTestField({
  lang,
  value,
  onChange,
}: {
  lang: Language;
  value: PregnancyTestResult | null;
  onChange: (v: PregnancyTestResult | null) => void;
}) {
  const option = (v: PregnancyTestResult, key: 'tr_pregTestPositive' | 'tr_pregTestNegative') => {
    const on = value === v;
    return (
      <TouchableOpacity
        onPress={() => onChange(on ? null : v)}
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        style={[styles.testChip, on && styles.testChipOn]}
      >
        <Text style={[styles.testChipTxt, on && styles.testChipTxtOn]}>{t(lang, key)}</Text>
      </TouchableOpacity>
    );
  };
  return (
    <View style={styles.testBox}>
      <Text style={styles.label}>{t(lang, 'tr_pregTestLabel')}</Text>
      <Text style={styles.hint}>{t(lang, 'tr_pregTestHint')}</Text>
      <View style={styles.testRow} accessibilityRole="radiogroup">
        {option('positive', 'tr_pregTestPositive')}
        {option('negative', 'tr_pregTestNegative')}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingVertical: 8 },
  label: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink, flexShrink: 1 },
  ctrl: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  btn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.softAqua,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  val: { fontFamily: FONT_FAMILY.extraBold, fontSize: 17, color: COLORS.deepTeal, minWidth: 38, textAlign: 'center' },
  hint: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.inkMuted, marginTop: 4 },
  moreBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10, alignSelf: 'flex-start' },
  moreTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 13, color: COLORS.deepTeal },
  testBox: { paddingVertical: 8, gap: 2 },
  testRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  testChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    backgroundColor: COLORS.softAqua,
    alignItems: 'center',
  },
  testChipOn: { backgroundColor: COLORS.deepTeal, borderColor: COLORS.deepTeal },
  testChipTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.deepTeal },
  testChipTxtOn: { color: '#FFFFFF' },
});
