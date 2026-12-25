import { useFields } from '../../stores/useFields';
import React, { useEffect } from 'react';
import {
  BackHandler,
  Image,
  Linking,
  Platform,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  Card,
  ConfirmDialog,
  ILLUSTRATIONS,
  KeyboardAwareScrollView,
  PrimaryButton,
  SectionTitle,
  SubPageHeader,
 showAppAlert } from '../../components/CommonUI';
import { PHARMACY_INFO } from '../../constants/pharmacy';
import { t, type Language } from '../../i18n/translations';
import { COLORS, PALETTE } from '../../theme';
import { PharmacyMapPreview } from './components/PharmacyMapPreview';
import { styles } from './styles';

/**
 * Contact page for the user's linked pharmacy: one-tap call, WhatsApp and email,
 * and Google Maps after a confirmation.
 */
export function PharmacyContactScreen({
  lang,
  parentBreadcrumb,
  onBack,
}: {
  lang: Language;
  parentBreadcrumb?: string;
  onBack: () => void;
}) {
  const [{ mapPromptOpen }, { mapPromptOpen: setMapPromptOpen }] = useFields(() => ({ mapPromptOpen: false }));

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
      showAppAlert({ title: PHARMACY_INFO.storeName, message: PHARMACY_INFO.phoneDisplay });
    }
  };

  const openWhatsApp = async () => {
    const text = encodeURIComponent(t(lang, 'whatsappGreeting'));
    try {
      await Linking.openURL(`https://wa.me/${PHARMACY_INFO.whatsappNumber}?text=${text}`);
    } catch {
      showAppAlert({ title: PHARMACY_INFO.storeName, message: PHARMACY_INFO.phoneDisplay });
    }
  };

  const openEmail = async () => {
    const url = `mailto:${PHARMACY_INFO.email}`;
    try {
      await Linking.openURL(url);
    } catch {
      showAppAlert({ title: PHARMACY_INFO.storeName, message: PHARMACY_INFO.email });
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
        showAppAlert({ title: t(lang, 'openInMapsTitle'), message: PHARMACY_INFO.address });
      }
    }
  };

  return (
    <View style={styles.container}>
      {/* Sub-page Back Navigation + Breadcrumbs + Store Header */}
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: parentBreadcrumb || t(lang, 'tab_home'), onPress: onBack },
          { label: t(lang, 'yourPharmacyTitle') },
        ]}
        left={<Image source={ILLUSTRATIONS.pharmacy} style={styles.headerIllus} resizeMode="cover" />}
        title={PHARMACY_INFO.storeName}
        subtitle={t(lang, 'pharmacySubtitle')}
      />

      <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>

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

        <PharmacyMapPreview lang={lang} onPress={() => setMapPromptOpen(true)} />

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
    </View>
  );
}
