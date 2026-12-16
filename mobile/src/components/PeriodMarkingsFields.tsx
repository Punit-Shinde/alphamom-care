import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LabeledInput } from './CommonUI';
import { t, type Language } from '../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../theme';

export const PERIOD_FLOW_OPTIONS = [
  { value: 'low', labelKey: 'flowLow' as const },
  { value: 'medium', labelKey: 'flowMedium' as const },
  { value: 'heavy', labelKey: 'flowHeavy' as const },
] as const;

export const PERIOD_SYMPTOM_KEYS = [
  'cramps',
  'backache',
  'bloating',
  'headache',
  'fatigue',
  'mood_swings',
  'nausea',
] as const;

export function CycleLengthSelector({
  lang,
  value,
  onChange,
}: {
  lang: Language;
  value: number;
  onChange: (days: number) => void;
}) {
  const isPreset = value === 28 || value === 32;
  return (
    <View style={styles.section}>
      <Text style={styles.label}>{t(lang, 'cycleLengthLabel')}</Text>
      <View style={styles.chipRow}>
        {[
          { days: 28, label: t(lang, 'cycle28Days') },
          { days: 32, label: t(lang, 'cycle32Days') },
        ].map((opt) => {
          const active = value === opt.days;
          return (
            <TouchableOpacity
              key={opt.days}
              activeOpacity={0.78}
              onPress={() => onChange(opt.days)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>{opt.label}</Text>
            </TouchableOpacity>
          );
        })}
        <TouchableOpacity
          activeOpacity={0.78}
          onPress={() => {
            if (isPreset) onChange(30);
          }}
          accessibilityRole="button"
          accessibilityState={{ selected: !isPreset }}
          style={[styles.chip, !isPreset && styles.chipActive]}
        >
          <Text style={[styles.chipTxt, !isPreset && styles.chipTxtActive]}>
            {t(lang, 'cycleCustomDays')}
          </Text>
        </TouchableOpacity>
      </View>
      {!isPreset ? (
        <LabeledInput
          label={t(lang, 'cycleCustomDays')}
          value={String(value)}
          onChangeText={(txt) => {
            const num = Number(txt.replace(/\D/g, ''));
            if (!txt.trim()) onChange(28);
            else if (Number.isFinite(num)) onChange(Math.min(45, Math.max(20, num)));
          }}
          keyboardType="numeric"
          placeholder="28"
        />
      ) : null}
    </View>
  );
}

export function PeriodMarkingsFields({
  lang,
  flowIntensity,
  setFlowIntensity,
  symptoms,
  setSymptoms,
  notes,
  setNotes,
}: {
  lang: Language;
  flowIntensity: string;
  setFlowIntensity: (v: string) => void;
  symptoms: string[];
  setSymptoms: (v: string[]) => void;
  notes: string;
  setNotes: (v: string) => void;
}) {
  const toggleSymptom = (key: string) => {
    setSymptoms(symptoms.includes(key) ? symptoms.filter((s) => s !== key) : [...symptoms, key]);
  };

  return (
    <View style={styles.section}>
      <Text style={styles.label}>{t(lang, 'periodFlowLabel')}</Text>
      <View style={styles.chipRow}>
        {PERIOD_FLOW_OPTIONS.map((opt) => {
          const active = flowIntensity === opt.value;
          return (
            <TouchableOpacity
              key={opt.value}
              activeOpacity={0.78}
              onPress={() => setFlowIntensity(active ? '' : opt.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.chip, active && styles.chipPinkActive]}
            >
              <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>{t(lang, opt.labelKey)}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <Text style={styles.label}>{t(lang, 'periodSymptomsLabel')}</Text>
      <View style={styles.chipRow}>
        {PERIOD_SYMPTOM_KEYS.map((key) => {
          const active = symptoms.includes(key);
          return (
            <TouchableOpacity
              key={key}
              activeOpacity={0.78}
              onPress={() => toggleSymptom(key)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>
                {t(lang, `symp_${key}` as any)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <LabeledInput
        label={t(lang, 'notes')}
        value={notes}
        onChangeText={setNotes}
        multiline
        placeholder={t(lang, 'advCycleDetailsSub')}
      />
    </View>
  );
}

export function formatPeriodMarkingsLine(lang: Language, cycle: any): string {
  const parts: string[] = [];
  if (cycle?.flowIntensity) {
    const flowMap: Record<string, 'flowLow' | 'flowMedium' | 'flowHeavy'> = {
      low: 'flowLow',
      medium: 'flowMedium',
      heavy: 'flowHeavy',
    };
    const key = flowMap[cycle.flowIntensity];
    parts.push(`${t(lang, 'periodFlowLabel')}: ${key ? t(lang, key) : cycle.flowIntensity}`);
  }
  if (Array.isArray(cycle?.symptoms) && cycle.symptoms.length > 0) {
    parts.push(
      cycle.symptoms.map((s: string) => t(lang, (`symp_${s}`) as any) || s).join(', ')
    );
  }
  return parts.join(' • ');
}

const styles = StyleSheet.create({
  section: { marginBottom: 8 },
  label: {
    fontFamily: FONT_FAMILY.bold,
    fontSize: 12.5,
    color: COLORS.ink,
    marginBottom: 6,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: PALETTE.grey[100],
    borderWidth: 1,
    borderColor: PALETTE.grey[300],
  },
  chipActive: {
    backgroundColor: COLORS.deepTeal,
    borderColor: COLORS.deepTeal,
  },
  chipPinkActive: {
    backgroundColor: COLORS.pinkDeep,
    borderColor: COLORS.pinkDeep,
  },
  chipTxt: {
    fontFamily: FONT_FAMILY.semiBold,
    fontSize: 12.5,
    color: PALETTE.grey[700],
  },
  chipTxtActive: {
    color: '#FFFFFF',
    fontFamily: FONT_FAMILY.bold,
  },
});
