import React from 'react';
import { TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Card, SectionTitle } from '../../../components/CommonUI';
import { TourTarget } from '../../../components/Tour';
import { t, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';

/** Account card that opens Get help (app tours, ask Alphi), laid out like the About card. */
export function HelpCard({ lang, onOpen }: { lang: Language; onOpen: () => void }) {
  return (
    <TourTarget id="settings.help">
      <Card>
        <TouchableOpacity activeOpacity={0.78} onPress={onOpen} accessibilityRole="button">
          <SectionTitle
            title={t(lang, 'helpTitle')}
            subtitle={t(lang, 'helpSub')}
            divider={false}
            alone
            right={<Ionicons name="chevron-forward" size={20} color={COLORS.deepTeal} />}
          />
        </TouchableOpacity>
      </Card>
    </TourTarget>
  );
}
