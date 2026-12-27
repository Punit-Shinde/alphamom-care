import React, { useEffect } from 'react';
import { BackHandler, Text, View } from 'react-native';
import { Switch } from 'react-native-paper';
import { Ionicons } from '@expo/vector-icons';
import {
  Card,
  InfoNotice,
  KeyboardAwareScrollView,
  PillBadge,
  PrimaryButton,
  SectionTitle,
  SubPageHeader,
} from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { HEADER_DIVIDER, COLORS } from '../../../theme';
import { MethodPicker, phaseLabel, StagePicker, stageHasMethod } from '../../OnboardingScreen';
import { ChildProfileModal } from '../../ChildCareScreen/components/ChildProfileModal';
import { useChildProfileForm } from '../../ChildCareScreen/hooks/useChildProfileForm';
import { useMyPhase } from '../hooks/useMyPhase';
import { styles } from '../styles';

/** Account > My Phase & Modules: change stage, method and the child switch at any time. */
export function MyPhasePage({ lang, onBack, onUserUpdated }: { lang: Language; onBack: () => void; onUserUpdated: (u: any) => void }) {
  const childForm = useChildProfileForm({
    setSelectedChildId: () => {},
    loadChildren: async () => {
      await phase.reloadRecords();
    },
    loadChildDetails: async () => {},
  });
  const phase = useMyPhase({ onUserUpdated, onAddChild: childForm.openNewChild });

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  const current = phaseLabel(lang, phase.profile.stage, phase.profile.method);
  const target = phaseLabel(lang, phase.stage, stageHasMethod(phase.stage) ? phase.method : null);
  const conflictText = !phase.conflict
    ? ''
    : phase.conflict.kind === 'pregnancy'
      ? t(lang, 'myPhasePregActiveMsg').replace('{v}', target)
      : t(lang, 'myPhaseCycleActiveMsg')
          .replace('{kind}', t(lang, phase.conflict.kind === 'ivf' ? 'methodIvf' : 'methodIui'))
          .replace('{v}', target);

  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[{ label: t(lang, 'tab_settings'), onPress: onBack }, { label: t(lang, 'myPhaseTitle') }]}
      />
      <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
        {phase.msg ? <InfoNotice text={phase.msg} tone="success" /> : null}
        {phase.error ? <InfoNotice text={phase.error} tone="error" /> : null}

        <Card>
          <SectionTitle title={t(lang, 'myPhaseStage')} subtitle={t(lang, 'myPhaseSub')} />
          <View style={{ alignItems: 'flex-start', marginBottom: 12 }}>
            <PillBadge label={t(lang, 'myPhaseNow').replace('{v}', current)} tone="peach" />
          </View>
          <StagePicker lang={lang} stage={phase.stage} onChange={phase.setStage} />
          {stageHasMethod(phase.stage) ? (
            <View style={{ marginTop: 6 }}>
              <MethodPicker lang={lang} stage={phase.stage} method={phase.method} onChange={phase.setMethod} />
            </View>
          ) : null}
          {conflictText ? <InfoNotice text={conflictText} tone="warning" /> : null}
        </Card>

        <Card>
          <View style={[styles.notifSwitchRow, HEADER_DIVIDER]}>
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
        </Card>

        <InfoNotice text={t(lang, 'myPhaseNothingDeleted')} tone="info" />
        <PrimaryButton
          label={t(lang, 'myPhaseSave')}
          onPress={phase.save}
          disabled={phase.unchanged}
          style={{ width: '100%', maxWidth: 520, alignSelf: 'center', marginTop: 4 }}
        />
      </KeyboardAwareScrollView>

      <ChildProfileModal lang={lang} form={childForm} />
    </View>
  );
}
