import { useFields } from '../../../stores/useFields';
import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ai, type AiKey } from '../../../ai/i18n';
import type { Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import { BUILD_FIELDS, type BuildField } from './textActions';
import { styles } from './styles';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

function Action({ icon, label, onPress, tone, testID }: { icon: IconName; label: string; onPress: () => void; tone?: 'primary' | 'plain'; testID?: string }) {
  const primary = tone === 'primary';
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      testID={testID}
      style={[styles.action, primary && styles.actionPrimary, tone === 'plain' && styles.actionDanger]}
    >
      <Ionicons name={icon} size={16} color={primary ? '#FFFFFF' : COLORS.deepTeal} />
      <Text style={primary ? styles.actionPrimaryTxt : tone === 'plain' ? styles.actionDangerTxt : styles.actionTxt}>{label}</Text>
    </TouchableOpacity>
  );
}

/**
 * What she can do with the words she selected on the photo, like the "Copy text" bar of a PC's
 * screenshot tool: copy, make a medicine, put them into one field, add them to a note, hide them.
 * With nothing selected: find the medicines on the photo, select all, or finish.
 */
export function ActionBar({
  lang,
  selectionText,
  medRows,
  build,
  added,
  noteParts,
  bottomInset,
  onCopy,
  onAddMedicine,
  onSetField,
  onAddNote,
  onHide,
  onClear,
  onFind,
  onAddRow,
  onAddAllRows,
  onSelectAll,
  onAddBuilt,
  onClearBuilt,
  onDone,
}: {
  lang: Language;
  selectionText: string;
  /** Rows "Find medicines" picked: text, and whether each is already added. */
  medRows: { text: string; added: boolean }[] | null;
  build: Partial<Record<BuildField, string>>;
  added: number;
  noteParts: number;
  bottomInset: number;
  onCopy: () => void;
  onAddMedicine: () => void;
  onSetField: (f: BuildField) => void;
  onAddNote: () => void;
  onHide: () => void;
  onClear: () => void;
  onFind: () => void;
  onAddRow: (i: number) => void;
  onAddAllRows: () => void;
  onSelectAll: () => void;
  onAddBuilt: () => void;
  onClearBuilt: () => void;
  onDone: () => void;
}) {
  const [{ setAs }, { setAs: setSetAs }] = useFields(() => ({ setAs: false }));
  const built = BUILD_FIELDS.filter((f) => build[f]);
  const doneLabel =
    added || noteParts
      ? ai(lang, 'sc_doneN', { n: added + (noteParts ? 1 : 0) })
      : ai(lang, 'sc_done');

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(bottomInset, 10) }]}>
      {built.length ? (
        // A medicine being built from pieces of the photo
        <View style={{ gap: 4 }} testID="scan-builder">
          <Text style={styles.barTitle}>{ai(lang, 'sc_building')}</Text>
          {built.map((f) => (
            <View key={f} style={styles.fieldRow}>
              <Text style={styles.fieldLabel}>{ai(lang, `sc_f_${f}` as AiKey)}</Text>
              <Text style={styles.fieldVal} numberOfLines={1}>
                {build[f]}
              </Text>
            </View>
          ))}
          <View style={styles.barRow}>
            <Action icon="add-circle-outline" label={ai(lang, 'sc_addBuilt')} onPress={onAddBuilt} tone="primary" testID="scan-add-built" />
            <Action icon="close" label={ai(lang, 'sc_clear')} onPress={onClearBuilt} tone="plain" />
          </View>
        </View>
      ) : null}

      {selectionText ? (
        <>
          <Text style={styles.selText} numberOfLines={3} testID="scan-selection">
            {selectionText}
          </Text>
          {setAs ? (
            <View style={styles.barRow}>
              {BUILD_FIELDS.map((f) => (
                <Action
                  key={f}
                  icon="arrow-forward"
                  label={ai(lang, `sc_f_${f}` as AiKey)}
                  onPress={() => {
                    setSetAs(false);
                    onSetField(f);
                  }}
                  testID={`scan-set-${f}`}
                />
              ))}
              <Action icon="close" label={ai(lang, 'sc_back')} onPress={() => setSetAs(false)} tone="plain" />
            </View>
          ) : (
            <View style={styles.barRow}>
              <Action icon="medkit-outline" label={ai(lang, 'sc_addMed')} onPress={onAddMedicine} tone="primary" testID="scan-add-med" />
              <Action icon="list-outline" label={ai(lang, 'sc_setAs')} onPress={() => setSetAs(true)} testID="scan-set-as" />
              <Action icon="document-text-outline" label={ai(lang, 'sc_addNote')} onPress={onAddNote} testID="scan-add-note" />
              <Action icon="copy-outline" label={ai(lang, 'sc_copy')} onPress={onCopy} />
              <Action icon="eye-off-outline" label={ai(lang, 'sc_hide')} onPress={onHide} testID="scan-hide" />
              <Action icon="close" label={ai(lang, 'sc_clear')} onPress={onClear} tone="plain" />
            </View>
          )}
        </>
      ) : medRows ? (
        <>
          <Text style={styles.barTitle}>{ai(lang, medRows.length ? 'sc_foundN' : 'sc_foundNone', { n: medRows.length })}</Text>
          <ScrollView style={{ maxHeight: 170 }}>
            {medRows.map((r, i) => (
              <View key={i} style={styles.medRow}>
                <Text style={styles.medTxt} numberOfLines={2}>
                  {r.text}
                </Text>
                {r.added ? (
                  <Ionicons name="checkmark-circle" size={20} color={COLORS.deepTeal} />
                ) : (
                  <Action icon="add" label={ai(lang, 'sc_add')} onPress={() => onAddRow(i)} testID={`scan-add-row-${i}`} />
                )}
              </View>
            ))}
          </ScrollView>
          <View style={styles.barRow}>
            {medRows.some((r) => !r.added) ? (
              <Action icon="add-circle-outline" label={ai(lang, 'sc_addAll')} onPress={onAddAllRows} testID="scan-add-all" />
            ) : null}
            <Action icon="checkmark" label={doneLabel} onPress={onDone} tone="primary" testID="scan-done" />
          </View>
        </>
      ) : (
        <>
          <Text style={styles.barMeta}>{ai(lang, 'sc_hintSelect')}</Text>
          <View style={styles.barRow}>
            <Action icon="sparkles-outline" label={ai(lang, 'sc_find')} onPress={onFind} testID="scan-find" />
            <Action icon="checkbox-outline" label={ai(lang, 'sc_selectAll')} onPress={onSelectAll} />
            <Action icon="checkmark" label={doneLabel} onPress={onDone} tone="primary" testID="scan-done" />
          </View>
        </>
      )}
      {added || noteParts ? (
        <Text style={styles.barMeta} testID="scan-added-count">
          {ai(lang, 'sc_addedSoFar', { n: added, notes: noteParts })}
        </Text>
      ) : null}
    </View>
  );
}
