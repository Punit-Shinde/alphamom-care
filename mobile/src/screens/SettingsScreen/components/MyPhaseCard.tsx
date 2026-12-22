import React from 'react';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, SectionTitle } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { usePhaseProfile } from '../../../state/useActiveMode';
import { COLORS } from '../../../theme';
import { phaseLabel } from '../../OnboardingScreen';

/** Account card that opens My Phase & Modules; shows her current stage. */
export function MyPhaseCard({ lang, onOpen }: { lang: Language; onOpen: () => void }) {
  const profile = usePhaseProfile();
  return (
    <Card>
      <TouchableOpacity activeOpacity={0.78} onPress={onOpen} accessibilityRole="button">
        <SectionTitle
          title={t(lang, 'myPhaseTitle')}
          subtitle={t(lang, 'myPhaseNow').replace('{v}', phaseLabel(lang, profile.stage, profile.method))}
          divider={false}
          alone
          right={<Ionicons name="chevron-forward" size={20} color={COLORS.deepTeal} />}
        />
      </TouchableOpacity>
    </Card>
  );
}
