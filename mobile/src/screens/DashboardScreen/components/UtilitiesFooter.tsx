import React from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ILLUSTRATIONS, PillBadge } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { COLORS, PALETTE } from '../../../theme';
import type { MainTab } from '../DashboardScreen';
import { styles } from '../styles';
import { FAMILY_SHARING_ENABLED } from '../../../config/features';
import { showFamilyComingSoon } from '../../../config/comingSoon';

export function UtilitiesFooter({
  lang,
  onNavigateTab,
  onOpenMedicineSubTab,
  onOpenPharmacy,
  onOpenDoctors,
  onOpenNotes,
  onOpenHealth,
}: {
  lang: Language;
  onNavigateTab: (tab: MainTab) => void;
  onOpenMedicineSubTab: (sub: 'today' | 'list' | 'history' | 'family') => void;
  onOpenPharmacy: () => void;
  onOpenDoctors?: () => void;
  onOpenNotes?: () => void;
  onOpenHealth?: () => void;
}) {
  return (
    <>
      {(onOpenNotes || onOpenHealth) ? (
        <View style={[styles.shellSection, styles.utilityRow]}>
          {onOpenNotes ? (
            <TouchableOpacity
              activeOpacity={0.82}
              onPress={onOpenNotes}
              accessibilityRole="button"
              style={styles.utilityCard}
            >
              <View style={[styles.utilityThumb, { alignItems: 'center', justifyContent: 'center' }]}>
                <Ionicons name="document-text-outline" size={18} color={COLORS.deepTeal} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.utilityTitle} numberOfLines={2}>{t(lang, 'homeUtilNotes')}</Text>
                <Text style={styles.utilitySub} numberOfLines={2}>{t(lang, 'homeUtilNotesSub')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={COLORS.deepTeal} />
            </TouchableOpacity>
          ) : null}

          {onOpenHealth ? (
            <TouchableOpacity
              activeOpacity={0.82}
              onPress={onOpenHealth}
              accessibilityRole="button"
              style={styles.utilityCard}
            >
              <View style={[styles.utilityThumb, { alignItems: 'center', justifyContent: 'center', backgroundColor: '#FEF4F6' }]}>
                <Ionicons name="pulse-outline" size={18} color={COLORS.pinkDeep} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.utilityTitle} numberOfLines={2}>{t(lang, 'homeUtilVitals')}</Text>
                <Text style={styles.utilitySub} numberOfLines={2}>{t(lang, 'homeUtilVitalsSub')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={COLORS.deepTeal} />
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      <View style={[styles.shellSection, styles.utilityRow]}>
        {onOpenDoctors ? (
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={onOpenDoctors}
            accessibilityRole="button"
            style={styles.utilityCard}
          >
            <Image source={ILLUSTRATIONS.doctorAvatar} style={styles.utilityThumb} resizeMode="cover" />
            <View style={{ flex: 1 }}>
              <Text style={styles.utilityTitle} numberOfLines={2}>{t(lang, 'homeUtilDoctors')}</Text>
              <Text style={styles.utilitySub} numberOfLines={2}>{t(lang, 'homeUtilDoctorsSub')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={COLORS.deepTeal} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={onOpenPharmacy}
            accessibilityRole="button"
            style={styles.utilityCard}
          >
            <Image source={ILLUSTRATIONS.pharmacy} style={styles.utilityThumb} resizeMode="cover" />
            <View style={{ flex: 1 }}>
              <Text style={styles.utilityTitle} numberOfLines={2}>{t(lang, 'homeUtilPharmacy')}</Text>
              <Text style={styles.utilitySub} numberOfLines={2}>{t(lang, 'homeUtilPharmacySub')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={COLORS.deepTeal} />
          </TouchableOpacity>
        )}

        <TouchableOpacity
            activeOpacity={0.82}
            onPress={() => {
              if (!FAMILY_SHARING_ENABLED) {
                showFamilyComingSoon(lang);
                return;
              }
              onOpenMedicineSubTab('family');
              onNavigateTab('medicines');
            }}
            accessibilityRole="button"
            style={styles.utilityCard}
          >
            <Image source={ILLUSTRATIONS.familyCare} style={styles.utilityThumb} resizeMode="cover" />
            <View style={{ flex: 1 }}>
              <Text style={styles.utilityTitle} numberOfLines={2}>{t(lang, 'addFamilyMemberShort')}</Text>
              {FAMILY_SHARING_ENABLED ? (
                <Text style={styles.utilitySub} numberOfLines={2}>{t(lang, 'familyAlertsShort')}</Text>
              ) : (
                <View style={{ alignSelf: 'flex-start', marginTop: 3 }}>
                  <PillBadge label={t(lang, 'comingSoonBadge')} tone="muted" size="sm" />
                </View>
              )}
            </View>
            <Ionicons name="chevron-forward" size={16} color={COLORS.deepTeal} />
          </TouchableOpacity>
      </View>

      {onOpenDoctors ? (
        <View style={[styles.shellSection, styles.utilityRow]}>
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={onOpenPharmacy}
            accessibilityRole="button"
            style={styles.utilityCard}
          >
            <Image source={ILLUSTRATIONS.pharmacy} style={styles.utilityThumb} resizeMode="cover" />
            <View style={{ flex: 1 }}>
              <Text style={styles.utilityTitle} numberOfLines={2}>{t(lang, 'homeUtilPharmacy')}</Text>
              <Text style={styles.utilitySub} numberOfLines={2}>{t(lang, 'homeUtilPharmacySub')}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={COLORS.deepTeal} />
          </TouchableOpacity>
        </View>
      ) : null}

      <TouchableOpacity
        activeOpacity={0.75}
        style={[styles.shellSection, styles.privacyLink]}
        onPress={() => onNavigateTab('settings')}
        accessibilityRole="button"
      >
        <Ionicons name="shield-checkmark" size={16} color={PALETTE.success.dark} />
        <Text style={styles.privacyLinkTxt}>{t(lang, 'dpdpShortSub')}</Text>
        <Ionicons name="chevron-forward" size={15} color={PALETTE.grey[600]} />
      </TouchableOpacity>
    </>
  );
}
