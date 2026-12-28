import React, { useEffect } from 'react';
import { Platform, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Constants from 'expo-constants';
import { LabeledInput, PrimaryButton } from '../../components/CommonUI';
import { showAppAlert } from '../../components/CommonUI/appAlertStore';
import { useFields } from '../../stores/useFields';
import { COLORS, FONT_FAMILY } from '../../theme';
import {
  CHECKLIST,
  checklistReport,
  loadChecklist,
  markCheck,
  noteCheck,
  resetChecklist,
  useChecklist,
  type CheckResult,
} from '../checklist';

const RESULT_TONE: Record<CheckResult, string> = { pass: '#1E8E5A', fail: '#C2410C', skip: '#6B7280' };
const RESULT_LABEL: Record<CheckResult, string> = { pass: 'Pass', fail: 'Fail', skip: 'Skip' };

function buildInfo(): string {
  const v = Constants.expoConfig?.version ?? '?';
  return `v${v} · ${Platform.OS} · ${new Date().toISOString().slice(0, 10)}`;
}

/** Phone-test steps with pass / fail / skip, an optional note, and a shareable text report. */
export function ChecklistSection() {
  const results = useChecklist();
  const [{ noteFor, draft }, set] = useFields(() => ({ noteFor: null as string | null, draft: '' }));
  useEffect(() => { void loadChecklist(); }, []);

  const done = CHECKLIST.filter((c) => results[c.id]).length;
  const failed = CHECKLIST.filter((c) => results[c.id]?.result === 'fail').length;

  return (
    <View>
      <Text style={s.summary}>
        {done} of {CHECKLIST.length} done{failed ? ` · ${failed} failed` : ''}
      </Text>
      {CHECKLIST.map((c, i) => {
        const r = results[c.id];
        const header = i === 0 || CHECKLIST[i - 1].area !== c.area ? c.area : null;
        return (
          <View key={c.id}>
            {header ? <Text style={s.area}>{header}</Text> : null}
            <View style={s.row}>
              <Text style={s.text}>{c.text}</Text>
              <View style={s.btns}>
                {(['pass', 'fail', 'skip'] as CheckResult[]).map((k) => {
                  const on = r?.result === k;
                  return (
                    <TouchableOpacity
                      key={k}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`${RESULT_LABEL[k]}: ${c.text}`}
                      onPress={() => void markCheck(c.id, k)}
                      style={[s.chip, on && { backgroundColor: RESULT_TONE[k], borderColor: RESULT_TONE[k] }]}
                    >
                      <Text style={[s.chipText, on && { color: '#FFFFFF' }]}>{RESULT_LABEL[k]}</Text>
                    </TouchableOpacity>
                  );
                })}
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel={`Note: ${c.text}`}
                  onPress={() => { set.noteFor(noteFor === c.id ? null : c.id); set.draft(r?.note ?? ''); }}
                  style={s.chip}
                >
                  <Text style={s.chipText}>{r?.note ? 'Note ✓' : 'Note'}</Text>
                </TouchableOpacity>
              </View>
              {noteFor === c.id ? (
                <View style={{ marginTop: 6 }}>
                  <LabeledInput label="What happened" value={draft} onChangeText={set.draft} multiline />
                  <PrimaryButton
                    label="Save note"
                    tone="outline"
                    onPress={async () => { await noteCheck(c.id, draft.trim()); set.noteFor(null); }}
                  />
                </View>
              ) : r?.note ? (
                <Text style={s.note}>{r.note}</Text>
              ) : null}
            </View>
          </View>
        );
      })}
      <PrimaryButton
        label="Share report"
        tone="teal"
        onPress={() => Share.share({ message: checklistReport(results, buildInfo()) }).catch(() => undefined)}
        style={{ marginTop: 12, marginBottom: 8 }}
      />
      <PrimaryButton
        label="Clear all results"
        tone="cancel"
        onPress={() =>
          showAppAlert({
            title: 'Clear all results?',
            message: 'Every pass, fail and note on this phone is removed.',
            buttons: [
              { label: 'Clear', tone: 'danger', onPress: () => void resetChecklist() },
              { label: 'Cancel', tone: 'cancel' },
            ],
          })
        }
      />
    </View>
  );
}

const s = StyleSheet.create({
  summary: { fontFamily: FONT_FAMILY.semiBold, color: COLORS.deepTeal, marginBottom: 6 },
  area: { fontFamily: FONT_FAMILY.bold, color: COLORS.deepTeal, marginTop: 12, marginBottom: 4, fontSize: 13 },
  row: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#E5E7EB' },
  text: { fontFamily: FONT_FAMILY.regular, color: '#1F2937', fontSize: 13, lineHeight: 18 },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  chip: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 14, paddingHorizontal: 12, minHeight: 32, justifyContent: 'center' },
  chipText: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: '#374151' },
  note: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: '#6B7280', marginTop: 4 },
});
