import React, { useEffect } from 'react';
import { BackHandler, Image, Linking, Platform, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  Card,
  ConfirmDialog,
  EditDeleteActions,
  EmptyState,
  ILLUSTRATIONS,
  KeyboardAwareScrollView,
  SubPageHeader,
  showAppAlert,
} from '../../components/CommonUI';
import { t, type Language } from '../../i18n/translations';
import {
  pharmacyDialNumber,
  pharmacyWhatsAppNumber,
  removePharmacy,
  usePharmacy,
  type PharmacyInfo,
} from '../../preferences/pharmacyPrefs';
import { useFields } from '../../stores/useFields';
import { COLORS, PALETTE } from '../../theme';
import { PharmacyFormModal } from './components/PharmacyFormModal';
import { styles } from './styles';

/**
 * Her own pharmacy, saved on this phone: empty until she adds one. Once saved, one card with
 * Call, WhatsApp and Maps (each once), the email when there is one, and Edit / Delete.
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
  const { pharmacy, loaded } = usePharmacy();
  const [{ mapPromptOpen, formOpen, formKey, removeOpen }, set] = useFields(() => ({
    mapPromptOpen: false,
    formOpen: false,
    formKey: 0,
    removeOpen: false,
  }));

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  const openForm = () => {
    set.formKey((k) => k + 1);
    set.formOpen(true);
  };

  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: parentBreadcrumb || t(lang, 'tab_home'), onPress: onBack },
          { label: t(lang, 'yourPharmacyTitle') },
        ]}
      />

      <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
        {!loaded ? null : pharmacy ? (
          <PharmacyDetails
            lang={lang}
            pharmacy={pharmacy}
            onMaps={() => set.mapPromptOpen(true)}
            onEdit={openForm}
            onDelete={() => set.removeOpen(true)}
          />
        ) : (
          <Card>
            <EmptyState
              imageSource={ILLUSTRATIONS.pharmacy}
              title={t(lang, 'pharmacyEmptyTitle')}
              description={t(lang, 'pharmacyEmptyDesc')}
              action={{ label: t(lang, 'pharmacyAddBtn'), onPress: openForm, testID: 'pharmacy-add' }}
            />
          </Card>
        )}
      </KeyboardAwareScrollView>

      <PharmacyFormModal
        key={formKey}
        lang={lang}
        visible={formOpen}
        editing={pharmacy}
        onClose={() => set.formOpen(false)}
      />

      <ConfirmDialog
        visible={mapPromptOpen}
        title={t(lang, 'openInMapsTitle')}
        message={t(lang, 'openInMapsConfirm')}
        confirmLabel={t(lang, 'openMapsBtn')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => set.mapPromptOpen(false)}
        onConfirm={() => {
          set.mapPromptOpen(false);
          if (pharmacy) void openMaps(lang, pharmacy);
        }}
      />

      <ConfirmDialog
        visible={removeOpen}
        title={t(lang, 'pharmacyRemoveTitle')}
        message={t(lang, 'pharmacyRemoveMsg').replace('{name}', pharmacy?.name || '')}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => set.removeOpen(false)}
        onConfirm={async () => {
          await removePharmacy();
          set.removeOpen(false);
        }}
      />
    </View>
  );
}

async function openMaps(lang: Language, p: PharmacyInfo) {
  const query = encodeURIComponent([p.name, p.address].filter(Boolean).join(', '));
  const webMapsUrl = `https://www.google.com/maps/search/?api=1&query=${query}`;
  try {
    await Linking.openURL(Platform.OS === 'android' ? `geo:0,0?q=${query}` : webMapsUrl);
  } catch {
    try {
      await Linking.openURL(webMapsUrl);
    } catch {
      showAppAlert({ title: t(lang, 'openInMapsTitle'), message: p.address || p.name });
    }
  }
}

function PharmacyDetails({
  lang,
  pharmacy: p,
  onMaps,
  onEdit,
  onDelete,
}: {
  lang: Language;
  pharmacy: PharmacyInfo;
  onMaps: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const call = async () => {
    try {
      await Linking.openURL(`tel:${pharmacyDialNumber(p.phone)}`);
    } catch {
      showAppAlert({ title: p.name, message: p.phone });
    }
  };
  const whatsapp = async () => {
    const text = encodeURIComponent(t(lang, 'pharmacyGreeting').replace('{name}', p.name));
    try {
      await Linking.openURL(`https://wa.me/${pharmacyWhatsAppNumber(p)}?text=${text}`);
    } catch {
      showAppAlert({ title: p.name, message: p.whatsapp || p.phone });
    }
  };
  const email = async () => {
    try {
      await Linking.openURL(`mailto:${p.email}`);
    } catch {
      showAppAlert({ title: p.name, message: p.email || '' });
    }
  };

  return (
    <Card>
      <View style={styles.storeRow}>
        <Image source={ILLUSTRATIONS.pharmacy} style={styles.headerIllus} resizeMode="cover" />
        <View style={{ flex: 1 }}>
          <Text style={styles.storeName} testID="pharmacy-store-name">{p.name}</Text>
          <Text style={styles.storePhone}>{p.phone}</Text>
          {p.whatsapp && p.whatsapp !== p.phone ? <Text style={styles.storeMeta}>WhatsApp: {p.whatsapp}</Text> : null}
        </View>
      </View>

      {p.address ? (
        <View style={styles.detailRow}>
          <View style={[styles.iconBox, { backgroundColor: PALETTE.warning.lighter }]}>
            <Ionicons name="location" size={18} color={PALETTE.warning.darker} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.detailLabel}>{t(lang, 'addressLabel')}</Text>
            <Text style={styles.detailValue}>{p.address}</Text>
          </View>
        </View>
      ) : null}

      {p.email ? (
        <TouchableOpacity onPress={email} activeOpacity={0.75} accessibilityRole="link" style={styles.detailRow}>
          <View style={[styles.iconBox, { backgroundColor: COLORS.lavender }]}>
            <Ionicons name="mail-outline" size={18} color={COLORS.lavenderDeep} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.detailLabel}>{t(lang, 'emailLabel')}</Text>
            <Text style={[styles.detailValue, styles.linkValue]}>{p.email}</Text>
          </View>
        </TouchableOpacity>
      ) : null}

      {/* Each way to reach the store once */}
      <View style={styles.actionRow}>
        <TouchableOpacity onPress={call} accessibilityRole="button" style={[styles.actBtn, { backgroundColor: COLORS.deepTeal }]}>
          <Ionicons name="call" size={15} color="#FFFFFF" />
          <Text style={[styles.actTxt, { color: '#FFFFFF' }]}>{t(lang, 'callNowBtn')}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={whatsapp} accessibilityRole="button" style={[styles.actBtn, { backgroundColor: '#E7F8EE' }]}>
          <Ionicons name="logo-whatsapp" size={15} color="#168A42" />
          <Text style={[styles.actTxt, { color: '#168A42' }]}>{t(lang, 'whatsappBtn')}</Text>
        </TouchableOpacity>
        {p.address ? (
          <TouchableOpacity onPress={onMaps} accessibilityRole="button" style={[styles.actBtn, { backgroundColor: COLORS.softAqua }]}>
            <Ionicons name="location-outline" size={15} color={COLORS.deepTeal} />
            <Text style={[styles.actTxt, { color: COLORS.deepTeal }]}>{t(lang, 'openMapsBtn')}</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      <View style={styles.footerRow}>
        <Text style={styles.savedHint}>{t(lang, 'pharmacySavedHint')}</Text>
        <EditDeleteActions onEdit={onEdit} onDelete={onDelete} testIDPrefix="pharmacy" />
      </View>
    </Card>
  );
}
