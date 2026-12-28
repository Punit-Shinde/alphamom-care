import React, { useCallback, useRef, type ComponentRef } from 'react';
import type { ScrollView } from 'react-native';
import { showAppAlert } from '../../../components/CommonUI/appAlertStore';
import { t, type Language } from '../../../i18n/translations';
import { field, useFields } from '../../../stores/useFields';
import type { SettingsSection } from '../accountPages';

/**
 * Account > Settings opens its cards in place: one at a time, all closed when the page opens.
 * Leaving My Phase with a change that is not saved (another card, back, or closing the drawer)
 * asks first instead of dropping it silently.
 */
export function useSettingsSections({ lang, closeDrawerNow, setStatusMsg }: {
  lang: Language;
  closeDrawerNow: () => void;
  setStatusMsg: React.Dispatch<React.SetStateAction<string>>;
}) {
  const [{ openSection, phaseDirty }, { openSection: setOpenSection, phaseDirty: setPhaseDirty }] = useFields(() => ({
    openSection: field<SettingsSection | null>(null),
    phaseDirty: false,
  }));
  const scrollerRef = useRef<ComponentRef<typeof ScrollView> | null>(null);
  /** Each card's top inside the scroll content, to bring the one that opens to the top. */
  const sectionY = useRef<Partial<Record<SettingsSection, number>>>({});
  const onPhaseDirty = useCallback((dirty: boolean) => setPhaseDirty(dirty), [setPhaseDirty]);

  const guard = (action: () => void) => {
    if (!phaseDirty) return action();
    showAppAlert({
      title: t(lang, 'discardPhaseTitle'),
      message: t(lang, 'discardPhaseMsg'),
      buttons: [
        { label: t(lang, 'keepEditing'), tone: 'cancel' },
        { label: t(lang, 'discardBtn'), tone: 'danger', onPress: () => { setPhaseDirty(false); action(); } },
      ],
    });
  };

  const toggleSection = (key: SettingsSection) => guard(() => {
    const opening = openSection !== key;
    setStatusMsg('');
    setOpenSection(opening ? key : null);
    // Wait for the card closing above it to shrink, then scroll the new one up
    if (opening) {
      setTimeout(() => {
        const y = sectionY.current[key];
        if (y !== undefined) scrollerRef.current?.scrollTo({ y: Math.max(0, y - 8), animated: true });
      }, 80);
    }
  });

  return {
    openSection,
    guard,
    closeDrawer: () => guard(closeDrawerNow),
    closeAll: () => setOpenSection(null),
    scrollerRef,
    sectionY,
    onPhaseDirty,
    toggleSection,
  };
}
