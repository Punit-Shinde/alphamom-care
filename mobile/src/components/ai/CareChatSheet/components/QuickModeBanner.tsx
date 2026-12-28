import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { ai } from '../../../../ai/i18n';
import { modelManager, useModelState } from '../../../../ai/model/modelRuntime';
import type { Language } from '../../../../i18n/translations';
import { COLORS } from '../../../../theme';
import { useFields } from '../../../../stores/useFields';
import { useDevForcedQuick } from '../../../../devTools/aiDebug';
import { styles } from '../styles';

/**
 * Shown above the chat while the AI model can't answer: Alphi still adds, logs, changes and
 * answers the common questions (decide.ts), so the chat stays open instead of a setup wall.
 * A one-line chip that opens to the full explanation, so it doesn't push the chat down.
 */
export function QuickModeBanner({ lang, onSetup }: { lang: Language; onSetup: () => void }) {
  const s = useModelState();
  const [{ expanded }, { expanded: setExpanded }] = useFields(() => ({ expanded: false }));
  const usable = ['installed', 'loading', 'ready'].includes(s.status);
  // Tester tools can force quick mode (always false otherwise)
  const forcedQuick = useDevForcedQuick(s.model?.id);
  if (usable && s.error !== 'loadFailed' && !forcedQuick) return null;

  const noRam = s.status === 'unsupported';
  const downloading = s.status === 'downloading' || s.status === 'paused' || s.status === 'verifying';
  const failed = usable && s.error === 'loadFailed';
  const body = failed ? ai(lang, 'qm_loadFailed') : ai(lang, noRam ? 'qm_bannerNoRam' : 'qm_banner');
  const action = failed
    ? { label: ai(lang, 'retry'), onPress: () => void modelManager.ensureEngine() }
    : downloading
      ? { label: ai(lang, 'qm_downloading', { p: Math.round(s.progress * 100) }), onPress: onSetup }
      : noRam
        ? null
        : { label: ai(lang, 'qm_setUp'), onPress: onSetup };

  // A model that failed to start stays spelled out: it's a problem, not a mode
  if (!expanded && !failed) {
    return (
      <TouchableOpacity onPress={() => setExpanded(true)} style={styles.qmChip} testID="alphi-quick-mode"
        accessibilityRole="button" accessibilityLabel={`${ai(lang, 'qm_chip')}. ${body}`}>
        <Ionicons name="flash-outline" size={14} color={COLORS.deepTeal} />
        <Text style={styles.qmChipTxt}>{ai(lang, 'qm_chip')}</Text>
        <Text style={styles.qmChipMore}>{ai(lang, 'qm_chipMore')}</Text>
      </TouchableOpacity>
    );
  }

  return (
    <View style={styles.qmBanner} testID="alphi-quick-mode">
      <Ionicons name="flash-outline" size={16} color={COLORS.deepTeal} />
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={styles.qmTxt}>{body}</Text>
        {action ? (
          <TouchableOpacity onPress={action.onPress} accessibilityRole="button" style={styles.qmBtn} hitSlop={6}>
            <Text style={styles.qmBtnTxt}>{action.label}</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
}
