import React, { useEffect } from 'react';
import { BackHandler, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { openCareChat } from '../../ai/store';
import { CareBotVector } from '../../components/ai/CareBotVector';
import { Card, KeyboardAwareScrollView, PrimaryButton, SectionTitle, SubPageHeader } from '../../components/CommonUI';
import { TOUR_NAMES, TOUR_ORDER, type TourId } from '../../components/Tour';
import { t, type Language } from '../../i18n/translations';
import { COLORS } from '../../theme';
import { styles } from './styles';

const TOUR_ICONS: Record<TourId, keyof typeof Ionicons.glyphMap> = {
  home: 'home-outline',
  alphi: 'sparkles-outline',
  fertility: 'flower-outline',
  pregnancy: 'heart-outline',
  children: 'happy-outline',
  medicines: 'medkit-outline',
  settings: 'person-outline',
};

/** Get help page opened from Account, laid out like About: replay the app tours or ask Alphi. */
export function HelpScreen({
  lang,
  onBack,
  onStartTour,
  onReplayAll,
}: {
  lang: Language;
  onBack: () => void;
  onStartTour: (id: TourId) => void;
  onReplayAll: () => void;
}) {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[{ label: t(lang, 'tab_settings'), onPress: onBack }, { label: t(lang, 'helpTitle') }]}
        left={
          <View style={styles.headerIcon}>
            <Ionicons name="help-buoy-outline" size={24} color={COLORS.deepTeal} />
          </View>
        }
        title={t(lang, 'helpTitle')}
      />

      <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
        <Card>
          <SectionTitle title={t(lang, 'helpToursTitle')} />
          <Text style={styles.hint}>{t(lang, 'helpToursHint')}</Text>
          {TOUR_ORDER.map((id, i) => (
            <TouchableOpacity
              key={id}
              activeOpacity={0.78}
              onPress={() => onStartTour(id)}
              accessibilityRole="button"
              style={[styles.row, i === TOUR_ORDER.length - 1 && styles.lastRow]}
            >
              <View style={styles.iconBox}>
                <Ionicons name={TOUR_ICONS[id]} size={18} color={COLORS.deepTeal} />
              </View>
              <Text style={styles.rowLabel}>{t(lang, TOUR_NAMES[id])}</Text>
              <Ionicons name="play-circle-outline" size={22} color={COLORS.deepTeal} />
            </TouchableOpacity>
          ))}
          <PrimaryButton label={t(lang, 'helpReplayAll')} tone="outline" onPress={onReplayAll} style={styles.replayAll} />
          <Text style={styles.hint}>{t(lang, 'helpReplayAllHint')}</Text>
        </Card>

        <Card>
          <View style={styles.askRow}>
            <CareBotVector mood="question" size={56} />
            <View style={{ flex: 1 }}>
              <Text style={styles.askTitle}>{t(lang, 'helpAskTitle')}</Text>
              <Text style={styles.body}>{t(lang, 'helpAskBody')}</Text>
            </View>
          </View>
          <PrimaryButton label={t(lang, 'helpAskBtn')} onPress={() => openCareChat()} style={styles.askBtn} />
        </Card>
      </KeyboardAwareScrollView>
    </View>
  );
}
