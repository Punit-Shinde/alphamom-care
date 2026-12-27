import type { BotMood } from '../../ai/store';
import type { TranslationKey } from '../../i18n/translations/en';
import type { MainTab } from '../../screens/DashboardScreen';

/** A spot on screen a tour step can point at; components mark it with <TourTarget id=...>. */
export type TourTargetId =
  | 'header.alphi'
  | 'header.bell'
  | 'header.account'
  | 'nav'
  | `nav.${MainTab}`
  | 'settings.preferences'
  | 'settings.help';

export type TourId = 'home' | 'alphi' | 'fertility' | 'pregnancy' | 'children' | 'medicines' | 'settings';

export interface TourStep {
  /** Highlighted spot; without one (or when it is off screen) the step shows in the middle. */
  target?: TourTargetId;
  title: TranslationKey;
  body: TranslationKey;
  mood: BotMood;
}

export interface Tour {
  /** The page the tour belongs to, opened first when the tour is replayed. Alphi's tour has none. */
  tab?: MainTab;
  /** Tour that starts right after this one the first time (home leads into meeting Alphi). */
  then?: TourId;
  steps: TourStep[];
}

export const TOURS: Record<TourId, Tour> = {
  home: {
    tab: 'home',
    then: 'alphi',
    steps: [
      { title: 'tourWelcomeTitle', body: 'tourWelcomeBody', mood: 'waving' },
      { target: 'nav.home', title: 'tourHomeTitle', body: 'tourHomeBody', mood: 'idle' },
      { target: 'nav', title: 'tourNavTitle', body: 'tourNavBody', mood: 'idle' },
      { target: 'header.bell', title: 'tourBellTitle', body: 'tourBellBody', mood: 'alert' },
      { target: 'header.account', title: 'tourAccountTitle', body: 'tourAccountBody', mood: 'idle' },
    ],
  },
  alphi: {
    steps: [
      { target: 'header.alphi', title: 'tourAlphiTitle', body: 'tourAlphiBody', mood: 'waving' },
      { target: 'header.alphi', title: 'tourAlphiPrivateTitle', body: 'tourAlphiPrivateBody', mood: 'thinking' },
      { target: 'header.alphi', title: 'tourAlphiMoodsTitle', body: 'tourAlphiMoodsBody', mood: 'alert' },
      { target: 'header.alphi', title: 'tourAlphiPlayTitle', body: 'tourAlphiPlayBody', mood: 'milestone' },
      { title: 'tourAlphiDoctorTitle', body: 'tourAlphiDoctorBody', mood: 'question' },
    ],
  },
  fertility: {
    tab: 'fertility',
    steps: [
      { target: 'nav.fertility', title: 'tourFertilityTitle', body: 'tourFertilityBody', mood: 'waving' },
      { title: 'tourFertilityEstTitle', body: 'tourFertilityEstBody', mood: 'thinking' },
      { title: 'tourFertilityMedTitle', body: 'tourFertilityMedBody', mood: 'medReminder' },
    ],
  },
  pregnancy: {
    tab: 'pregnancy',
    steps: [
      { target: 'nav.pregnancy', title: 'tourPregnancyTitle', body: 'tourPregnancyBody', mood: 'waving' },
      { title: 'tourPregnancyWeekTitle', body: 'tourPregnancyWeekBody', mood: 'milestone' },
      { title: 'tourPregnancyLogsTitle', body: 'tourPregnancyLogsBody', mood: 'idle' },
    ],
  },
  children: {
    tab: 'children',
    steps: [
      { target: 'nav.children', title: 'tourChildrenTitle', body: 'tourChildrenBody', mood: 'waving' },
      { title: 'tourChildrenVaxTitle', body: 'tourChildrenVaxBody', mood: 'alert' },
      { title: 'tourChildrenGrowthTitle', body: 'tourChildrenGrowthBody', mood: 'milestone' },
    ],
  },
  medicines: {
    tab: 'medicines',
    steps: [
      { target: 'nav.medicines', title: 'tourMedicinesTitle', body: 'tourMedicinesBody', mood: 'waving' },
      { title: 'tourMedicinesDoseTitle', body: 'tourMedicinesDoseBody', mood: 'medReminder' },
      { title: 'tourMedicinesFamilyTitle', body: 'tourMedicinesFamilyBody', mood: 'idle' },
      { title: 'tourMedicinesApptTitle', body: 'tourMedicinesApptBody', mood: 'alert' },
    ],
  },
  settings: {
    tab: 'settings',
    steps: [
      { target: 'settings.preferences', title: 'tourSettingsTitle', body: 'tourSettingsBody', mood: 'waving' },
      { title: 'tourSettingsDataTitle', body: 'tourSettingsDataBody', mood: 'thinking' },
      { target: 'settings.help', title: 'tourSettingsHelpTitle', body: 'tourSettingsHelpBody', mood: 'question' },
    ],
  },
};

/** Order of tours in the Get help list. */
export const TOUR_ORDER: TourId[] = ['home', 'alphi', 'fertility', 'pregnancy', 'children', 'medicines', 'settings'];

/** Name of each tour in the Get help list. */
export const TOUR_NAMES: Record<TourId, TranslationKey> = {
  home: 'tour_home',
  alphi: 'tour_alphi',
  fertility: 'tab_fertility',
  pregnancy: 'tab_pregnancy',
  children: 'nav_children',
  medicines: 'tab_medicines',
  settings: 'tab_settings',
};
