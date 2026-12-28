import React, { useEffect } from 'react';
import { Text, View } from 'react-native';
import { Switch } from 'react-native-paper';
import { Ionicons } from '@expo/vector-icons';
import { InfoNotice, PrimaryButton } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import { MethodPicker, phaseLabel, StagePicker, stageHasMethod } from '../../OnboardingScreen';
import { ChildProfileModal } from '../../ChildCareScreen/components/ChildProfileModal';
import { useChildProfileForm } from '../../ChildCareScreen/hooks/useChildProfileForm';
import { useMyPhase } from '../hooks/useMyPhase';
import { styles } from '../styles';

/**
 * Account > Settings > My Phase & Modules, shown inside its expandable card: change stage,
 * method and the child switch at any time. Tells the parent when there is an unsaved change, so
 * closing the card or the drawer can ask before throwing it away.
 */
export function MyPhaseSection({ lang, onUserUpdated, onDirtyChange }: {
  lang: Language;
  onUserUpdated: (u: any) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const childForm = useChildProfileForm({
    setSelectedChildId: () => {},
    loadChildren: async () => {
      await phase.reloadRecords();
    },
    loadChildDetails: async () => {},
  });
  const phase = useMyPhase({ onUserUpdated, onAddChild: childForm.openNewChild });

  const dirty = !phase.unchanged;
  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);
  // Closed (or the drawer gone): nothing is pending any more
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);

  const target = phaseLabel(lang, phase.stage, stageHasMethod(phase.stage) ? phase.method : null);
  const conflictText = !phase.conflict
    ? ''
    : phase.conflict.kind === 'pregnancy'
      ? t(lang, 'myPhasePregActiveMsg').replace('{v}', target)
      : t(lang, 'myPhaseCycleActiveMsg')
          .replace('{kind}', t(lang, phase.conflict.kind === 'ivf' ? 'methodIvf' : 'methodIui'))
          .replace('{v}', target);

  return (
    <View>
      {phase.msg ? <InfoNotice text={phase.msg} tone="success" /> : null}
      {phase.error ? <InfoNotice text={phase.error} tone="error" /> : null}

      {/* The card's own subtitle already says the current phase */}
      <StagePicker lang={lang} stage={phase.stage} onChange={phase.setStage} />
      {stageHasMethod(phase.stage) ? (
        <View style={{ marginTop: 6 }}>
          <MethodPicker lang={lang} stage={phase.stage} method={phase.method} onChange={phase.setMethod} />
        </View>
      ) : null}
      {conflictText ? <InfoNotice text={conflictText} tone="warning" /> : null}

      <View style={[styles.notifSwitchRow, styles.phaseChildRow]}>
        <View style={styles.notifIconBox}>
          <Ionicons name="happy-outline" size={18} color={COLORS.deepTeal} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.notifTitle}>{t(lang, 'myPhaseChildLabel')}</Text>
          <Text style={styles.notifSub}>
            {phase.stage === 'child_only' ? t(lang, 'myPhaseChildForced') : t(lang, 'myPhaseChildSub')}
          </Text>
        </View>
        <Switch
          value={phase.hasChildren}
          disabled={phase.stage === 'child_only'}
          onValueChange={phase.setHasChildren}
          color={COLORS.deepTeal}
          accessibilityLabel={t(lang, 'myPhaseChildLabel')}
        />
      </View>

      {/* Save only once something changed: until then the card ends at the child switch */}
      {dirty ? (
        <>
          <InfoNotice text={t(lang, 'myPhaseNothingDeleted')} tone="info" />
          <PrimaryButton
            label={t(lang, 'myPhaseSave')}
            onPress={phase.save}
            style={{ width: '100%', marginTop: 4 }}
          />
        </>
      ) : null}

      <ChildProfileModal lang={lang} form={childForm} />
    </View>
  );
}
