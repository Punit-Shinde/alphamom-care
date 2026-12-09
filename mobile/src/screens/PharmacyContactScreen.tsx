import React, { useEffect, useState } from 'react';
import {
  Alert,
  BackHandler,
  Image,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import {
  Card,
  ConfirmDialog,
  ILLUSTRATIONS,
  KeyboardAwareScrollView,
  PillBadge,
  PrimaryButton,
  SectionTitle,
} from '../components/CommonUI';
import { PHARMACY_INFO } from '../constants/pharmacy';
import { t, type Language } from '../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../theme';

/**
 * Contact page for the user's linked pharmacy: one-tap call, WhatsApp and email,
 * and Google Maps after a confirmation.
 */
export function PharmacyContactScreen({
  lang,
  onBack,
}: {
  lang: Language;
  onBack: () => void;
}) {
  const [mapPromptOpen, setMapPromptOpen] = useState(false);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  const openDialpad = async () => {
    const url = `tel:${PHARMACY_INFO.phoneDial}`;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(PHARMACY_INFO.storeName, PHARMACY_INFO.phoneDisplay);
    }
  };

  const openWhatsApp = async () => {
    const text = encodeURIComponent(t(lang, 'whatsappGreeting'));
    try {
      await Linking.openURL(`https://wa.me/${PHARMACY_INFO.whatsappNumber}?text=${text}`);
    } catch {
      Alert.alert(PHARMACY_INFO.storeName, PHARMACY_INFO.phoneDisplay);
    }
  };

  const openEmail = async () => {
    const url = `mailto:${PHARMACY_INFO.email}`;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(PHARMACY_INFO.storeName, PHARMACY_INFO.email);
    }
  };

  const openGoogleMaps = async () => {
    setMapPromptOpen(false);
    const query = encodeURIComponent(`${PHARMACY_INFO.storeName}, ${PHARMACY_INFO.address}`);
    const geoUrl = `geo:0,0?q=${query}`;
    const webMapsUrl = `https://www.google.com/maps/search/?api=1&query=${query}`;

    try {
      if (Platform.OS === 'android') {
        await Linking.openURL(geoUrl);
      } else {
        await Linking.openURL(webMapsUrl);
      }
    } catch {
      try {
        await Linking.openURL(webMapsUrl);
      } catch {
        Alert.alert(t(lang, 'openInMapsTitle'), PHARMACY_INFO.address);
      }
    }
  };

  return (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Visible Back Navigation Bar (works across iOS, Android, and Web) */}
      <View style={styles.backBar}>
        <TouchableOpacity
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t(lang, 'back')}
          style={styles.backBtn}
        >
          <Ionicons name="arrow-back" size={18} color={COLORS.deepTeal} />
          <Text style={styles.backBtnTxt}>{t(lang, 'back')}</Text>
        </TouchableOpacity>
      </View>

      {/* Pharmacy Header Card */}
      <Card style={styles.heroCard}>
        <View style={styles.heroRow}>
          <Image source={ILLUSTRATIONS.pharmacy} style={styles.pharmacyIllus} resizeMode="cover" />
          <View style={{ flex: 1 }}>
            <PillBadge label={t(lang, 'yourPharmacyTitle')} tone="teal" />
            <Text style={styles.storeTitle}>{PHARMACY_INFO.storeName}</Text>
            <Text style={styles.storeSub}>{t(lang, 'pharmacySubtitle')}</Text>
          </View>
        </View>
      </Card>

      {/* Contact Details Card */}
      <Card>
        <SectionTitle title={t(lang, 'contactPageTitle')} subtitle={t(lang, 'contactShortSub')} />

        {/* Contact Name */}
        <View style={styles.detailRow}>
          <View style={[styles.iconBox, { backgroundColor: COLORS.softAqua }]}>
            <Ionicons name="person-outline" size={18} color={COLORS.deepTeal} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.detailLabel}>{t(lang, 'pharmacyContactNameLabel')}</Text>
            <Text style={styles.detailValue}>{PHARMACY_INFO.storeName}</Text>
          </View>
        </View>

        {/* Tappable Phone Number -> Opens Mobile Dialpad */}
        <TouchableOpacity onPress={openDialpad} activeOpacity={0.75} accessibilityRole="button" style={styles.detailRow}>
          <View style={[styles.iconBox, { backgroundColor: PALETTE.success.lighter }]}>
            <Ionicons name="call" size={18} color={PALETTE.success.darker} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.detailLabel}>{t(lang, 'phoneNumberLabel')}</Text>
            <Text style={[styles.detailValue, styles.linkValue]}>{PHARMACY_INFO.phoneDisplay}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={PALETTE.grey[600]} />
        </TouchableOpacity>

        {/* WhatsApp chat with a ready greeting */}
        <TouchableOpacity onPress={openWhatsApp} activeOpacity={0.75} accessibilityRole="button" style={styles.detailRow}>
          <View style={[styles.iconBox, { backgroundColor: '#E7F8EE' }]}>
            <Ionicons name="logo-whatsapp" size={19} color="#168A42" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.detailLabel}>WhatsApp</Text>
            <Text style={[styles.detailValue, styles.linkValue]}>{PHARMACY_INFO.phoneDisplay}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={PALETTE.grey[600]} />
        </TouchableOpacity>

        {/* Tappable Email */}
        <TouchableOpacity onPress={openEmail} activeOpacity={0.75} accessibilityRole="button" style={styles.detailRow}>
          <View style={[styles.iconBox, { backgroundColor: COLORS.lavender }]}>
            <Ionicons name="mail-outline" size={18} color={COLORS.lavenderDeep} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.detailLabel}>{t(lang, 'emailLabel')}</Text>
            <Text style={[styles.detailValue, styles.linkValue]}>{PHARMACY_INFO.email}</Text>
          </View>
          <Ionicons name="open-outline" size={17} color={COLORS.deepTeal} />
        </TouchableOpacity>

        {/* Address */}
        <TouchableOpacity onPress={() => setMapPromptOpen(true)} activeOpacity={0.75} accessibilityRole="button" style={[styles.detailRow, { borderBottomWidth: 0, marginBottom: 0, paddingBottom: 0 }]}>
          <View style={[styles.iconBox, { backgroundColor: PALETTE.warning.lighter }]}>
            <Ionicons name="location" size={18} color={PALETTE.warning.darker} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.detailLabel}>{t(lang, 'addressLabel')}</Text>
            <Text style={styles.detailValue}>{PHARMACY_INFO.address}</Text>
          </View>
        </TouchableOpacity>
      </Card>

      {/* Location on Map Card */}
      <Card>
        <SectionTitle
          title={t(lang, 'locationMapTitle')}
          subtitle={t(lang, 'tapMapToOpenHint')}
        />

        <TouchableOpacity
          activeOpacity={0.86}
          onPress={() => setMapPromptOpen(true)}
          style={styles.mapFrame}
          accessibilityRole="button"
          accessibilityLabel={t(lang, 'openInMapsTitle')}
        >
          <Svg width="100%" height="190" viewBox="0 0 360 190">
            {/* Map Background & City Blocks */}
            <Rect x="0" y="0" width="360" height="190" fill="#EDF6F5" />
            <Rect x="16" y="14" width="96" height="58" rx="8" fill="#E1EFEA" />
            <Rect x="134" y="14" width="104" height="58" rx="8" fill="#E6F2EC" />
            <Rect x="258" y="14" width="88" height="58" rx="8" fill="#DCEEEB" />
            <Rect x="16" y="102" width="110" height="72" rx="8" fill="#E3EFE8" />
            <Rect x="148" y="102" width="102" height="72" rx="8" fill="#DAEBE7" />
            <Rect x="268" y="102" width="78" height="72" rx="8" fill="#E5F1EC" />

            {/* Streets */}
            <Line x1="0" y1="86" x2="360" y2="86" stroke="#FFFFFF" strokeWidth="14" />
            <Line x1="0" y1="86" x2="360" y2="86" stroke="#CFE3E0" strokeWidth="1.5" strokeDasharray="6 4" />
            <Line x1="124" y1="0" x2="124" y2="190" stroke="#FFFFFF" strokeWidth="12" />
            <Line x1="250" y1="0" x2="250" y2="190" stroke="#FFFFFF" strokeWidth="10" />

            {/* Road Labels */}
            <SvgText x="32" y="90" fill="#4E6B6E" fontSize="9.5" fontWeight="700">
              Khamla Road
            </SvgText>
            <SvgText x="134" y="164" fill="#4E6B6E" fontSize="9" fontWeight="700">
              Deonagar, Nagpur
            </SvgText>

            {/* Location Pin for the pharmacy */}
            <Circle cx="186" cy="86" r="22" fill="#2B6E70" opacity="0.16" />
            <Path
              d="M 186 42 C 173 42, 163 52, 163 64 C 163 79, 186 98, 186 98 C 186 98, 209 79, 209 64 C 209 52, 199 42, 186 42 Z"
              fill="#FF5630"
            />
            <Circle cx="186" cy="64" r="8" fill="#FFFFFF" />

            {/* Pin Label Bubble */}
            <Rect x="128" y="104" width="116" height="24" rx="12" fill="#FFFFFF" stroke="#B7E4DF" strokeWidth="1.5" />
            <SvgText x="186" y="119.5" textAnchor="middle" fill="#1F6E75" fontSize="10.5" fontWeight="800">
              {PHARMACY_INFO.storeName}
            </SvgText>
          </Svg>

          <View style={styles.mapFooterBar}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Ionicons name="navigate-circle" size={18} color={COLORS.deepTeal} />
              <Text style={styles.mapFooterText} numberOfLines={1}>
                {PHARMACY_INFO.area}
              </Text>
            </View>
            <Text style={styles.mapFooterLink}>{t(lang, 'openMapsBtn')}</Text>
          </View>
        </TouchableOpacity>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <PrimaryButton
            label={t(lang, 'callNowBtn')}
            onPress={openDialpad}
            style={{ flex: 1 }}
          />
          <PrimaryButton
            label={t(lang, 'whatsappBtn')}
            onPress={openWhatsApp}
            style={{ flex: 1 }}
          />
        </View>
        <PrimaryButton
          label={t(lang, 'openMapsBtn')}
          tone="outline"
          onPress={() => setMapPromptOpen(true)}
          style={{ marginTop: 10 }}
        />
      </Card>

      <ConfirmDialog
        visible={mapPromptOpen}
        title={t(lang, 'openInMapsTitle')}
        message={t(lang, 'openInMapsConfirm')}
        confirmLabel={t(lang, 'openMapsBtn')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setMapPromptOpen(false)}
        onConfirm={openGoogleMaps}
      />
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  content: { padding: 16, paddingBottom: 32 },
  backBar: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    marginBottom: 10,
    alignItems: 'flex-start',
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    borderRadius: RADII.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 40,
  },
  backBtnTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 13, color: COLORS.deepTeal },
  heroCard: { borderWidth: 1.5, borderColor: COLORS.aquaBorder },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pharmacyIllus: {
    width: 60,
    height: 60,
    borderRadius: 16,
    backgroundColor: COLORS.softAqua,
  },
  storeTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 20, color: COLORS.deepTeal, marginTop: 4 },
  storeSub: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: PALETTE.grey[700], marginTop: 2 },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 12,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: PALETTE.grey[200],
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailLabel: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: PALETTE.grey[700] },
  detailValue: { fontFamily: FONT_FAMILY.bold, fontSize: 14, color: COLORS.ink, marginTop: 2 },
  linkValue: { color: COLORS.deepTeal, textDecorationLine: 'underline' },
  mapFrame: {
    borderRadius: RADII.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    backgroundColor: '#FFFFFF',
  },
  mapFooterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: PALETTE.grey[200],
  },
  mapFooterText: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: COLORS.ink, flex: 1 },
  mapFooterLink: { fontFamily: FONT_FAMILY.extraBold, fontSize: 12, color: COLORS.deepTeal },
});
