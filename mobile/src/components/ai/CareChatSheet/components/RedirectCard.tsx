import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { PendingDraft } from '../../../../ai/actions/draftTypes';
import { ai } from '../../../../ai/i18n';
import { openAppPage, type AlphiPage } from '../../../../ai/store';
import { t, type Language } from '../../../../i18n/translations';
import { isPageVisible, moduleOffReply, pageModule } from '../../../../ai/chat/phaseGate';
import { usePhaseProfile } from '../../../../state/useActiveMode';
import { draftCardStyles as card } from './ActionPreviewCard';

/** Page names as the user sees them in the app. */
export function pageLabel(lang: Language, page: AlphiPage): string {
  switch (page) {
    case 'home':
      return t(lang, 'tab_home');
    case 'fertility':
      return t(lang, 'tab_fertility');
    case 'pregnancy':
      return t(lang, 'tab_pregnancy');
    case 'children':
      return t(lang, 'nav_children');
    case 'settings':
      return t(lang, 'tab_settings');
    case 'medicines':
      return t(lang, 'tab_medicines');
    case 'medList':
      return t(lang, 'allMedicinesTab');
    case 'appointments':
      return t(lang, 'appointmentsTitle');
    case 'family':
      return t(lang, 'familyPageTitle');
    case 'doctors':
      return t(lang, 'doctorsClinicsTitle');
    case 'careNotes':
      return t(lang, 'careNotesTitle');
    case 'health':
      return t(lang, 'globalHealthTitle');
    case 'pharmacy':
      return t(lang, 'pharmacyPageTitle');
    case 'insights':
      return ai(lang, 'insightsTitle');
  }
}

/** Something Alphi cannot do from chat: says so and opens the page where it is done. */
export function RedirectCard({ draft, lang }: { draft: PendingDraft; lang: Language }) {
  const page = draft.redirect!.page;
  const name = pageLabel(lang, page);
  const profile = usePhaseProfile();
  // A card from an older chat whose page is now off for her stage: no link, say how to turn it on
  if (!isPageVisible(profile, page)) {
    const mod = pageModule(page);
    return (
      <View style={card.card}>
        <Text style={card.headerTitle}>{name}</Text>
        <Text style={card.meta}>{mod ? moduleOffReply(lang, mod) : name}</Text>
        <View style={card.headerDivider} />
      </View>
    );
  }
  return (
    <View style={card.card}>
      <Text style={card.headerTitle}>{name}</Text>
      <Text style={card.meta}>{t(lang, 'redirectBody').replace('{page}', name)}</Text>
      <View style={card.headerDivider} />
      <TouchableOpacity onPress={() => openAppPage(page)} style={[card.btn, card.btnPrimary]} accessibilityRole="button">
        <Ionicons name="open-outline" size={14} color="#FFFFFF" />
        <Text style={card.btnPrimaryTxt}>{t(lang, 'redirectOpen').replace('{page}', name)}</Text>
      </TouchableOpacity>
    </View>
  );
}
