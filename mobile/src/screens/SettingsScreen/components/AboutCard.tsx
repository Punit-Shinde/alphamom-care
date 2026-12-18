import React from 'react';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, SectionTitle } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';

export function AboutCard({
  lang,
  setAboutOpen,
}: {
  lang: Language;
  setAboutOpen: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  return (
    <Card>
      {/* Same title style as the other Settings cards */}
      <TouchableOpacity activeOpacity={0.78} onPress={() => setAboutOpen(true)} accessibilityRole="button">
        <SectionTitle
          title={t(lang, 'aboutTitle')}
          subtitle={t(lang, 'aboutSub')}
          divider={false}
          alone
          right={<Ionicons name="chevron-forward" size={20} color={COLORS.deepTeal} />}
        />
      </TouchableOpacity>
    </Card>
  );
}
