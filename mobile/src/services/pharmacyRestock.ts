import { Linking } from 'react-native';
import { showAppAlert } from '../components/CommonUI';
import { PHARMACY_INFO } from '../constants/pharmacy';
import { t, type Language } from '../i18n/translations';

/**
 * "Out of stock" as a skip or pause reason: offer to order the medicine from the pharmacy
 * on WhatsApp (or call), instead of the reason only being stored.
 */
export function offerPharmacyRestock(lang: Language, medicineName?: string | null) {
  const name = String(medicineName || '').trim();
  const message = t(lang, 'restockWhatsappText').replace('{name}', name || t(lang, 'restockMyMedicine'));
  showAppAlert({
    title: t(lang, 'restockTitle'),
    message: t(lang, 'restockBody').replace('{store}', PHARMACY_INFO.storeName),
    buttons: [
      { label: t(lang, 'cancel'), tone: 'cancel' },
      {
        label: t(lang, 'restockCallBtn'),
        tone: 'cancel',
        onPress: () => void Linking.openURL(`tel:${PHARMACY_INFO.phoneDial}`).catch(() => {}),
      },
      {
        label: t(lang, 'restockWhatsappBtn'),
        onPress: () =>
          void Linking.openURL(`https://wa.me/${PHARMACY_INFO.whatsappNumber}?text=${encodeURIComponent(message)}`).catch(() =>
            showAppAlert({ title: PHARMACY_INFO.storeName, message: PHARMACY_INFO.phoneDisplay })
          ),
      },
    ],
  });
}
