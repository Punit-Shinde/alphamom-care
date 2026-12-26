import { Linking } from 'react-native';
import { showAppAlert } from '../components/CommonUI';
import { getCurrentPharmacy, pharmacyDialNumber, pharmacyWhatsAppNumber } from '../preferences/pharmacyPrefs';
import { t, type Language } from '../i18n/translations';

/**
 * "Out of stock" as a skip or pause reason: offer to order the medicine from the pharmacy
 * on WhatsApp (or call), instead of the reason only being stored.
 */
export function offerPharmacyRestock(lang: Language, medicineName?: string | null) {
  const name = String(medicineName || '').trim();
  const pharmacy = getCurrentPharmacy();
  // No saved store: say where to add one instead of offering a call to nobody
  if (!pharmacy) {
    showAppAlert({ title: t(lang, 'restockTitle'), message: `${t(lang, 'pharmacyEmptyTitle')}: ${t(lang, 'pharmacyEmptyDesc')}` });
    return;
  }
  const message = t(lang, 'restockWhatsappText').replace('{name}', name || t(lang, 'restockMyMedicine'));
  showAppAlert({
    title: t(lang, 'restockTitle'),
    message: t(lang, 'restockBody').replace('{store}', pharmacy.name),
    buttons: [
      { label: t(lang, 'cancel'), tone: 'cancel' },
      {
        label: t(lang, 'restockCallBtn'),
        tone: 'cancel',
        onPress: () => void Linking.openURL(`tel:${pharmacyDialNumber(pharmacy.phone)}`).catch(() => {}),
      },
      {
        label: t(lang, 'restockWhatsappBtn'),
        onPress: () =>
          void Linking.openURL(`https://wa.me/${pharmacyWhatsAppNumber(pharmacy)}?text=${encodeURIComponent(message)}`).catch(() =>
            showAppAlert({ title: pharmacy.name, message: pharmacy.phone })
          ),
      },
    ],
  });
}
