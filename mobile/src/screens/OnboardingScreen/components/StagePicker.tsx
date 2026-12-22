import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { ConceptionMethod, Stage } from '@shared/phaseProfile';
import { SegmentedTabs } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS, FONT_FAMILY } from '../../../theme';
import { METHOD_KEYS, STAGE_OPTIONS } from '../utils';
import { ChoiceCard } from './ChoiceCard';

/** The four stages: three big cards and the smaller "Just my child / family meds" row. */
export function StagePicker({
  lang,
  stage,
  onChange,
}: {
  lang: Language;
  stage: Stage | null;
  onChange: (s: Stage) => void;
}) {
  return (
    <View accessibilityRole="radiogroup">
      {STAGE_OPTIONS.map((o) => (
        <ChoiceCard
          key={o.stage}
          icon={o.icon}
          title={t(lang, o.title)}
          subtitle={t(lang, o.sub)}
          selected={stage === o.stage}
          onPress={() => onChange(o.stage)}
          compact={o.stage === 'child_only'}
        />
      ))}
    </View>
  );
}

/** Natural / IVF / IUI, with the question above it (trying: how; pregnant: how she conceived). */
export function MethodPicker({
  lang,
  stage,
  method,
  onChange,
}: {
  lang: Language;
  stage: Stage;
  method: ConceptionMethod;
  onChange: (m: ConceptionMethod) => void;
}) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{t(lang, stage === 'pregnancy' ? 'onbMethodPregnant' : 'onbMethodTrying')}</Text>
      <SegmentedTabs
        value={method}
        onChange={(v) => onChange(v as ConceptionMethod)}
        options={(Object.keys(METHOD_KEYS) as ConceptionMethod[]).map((m) => ({ value: m, label: t(lang, METHOD_KEYS[m]) }))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 14 },
  label: { fontFamily: FONT_FAMILY.bold, fontSize: 14, lineHeight: 20, color: COLORS.ink, marginBottom: 8 },
});
