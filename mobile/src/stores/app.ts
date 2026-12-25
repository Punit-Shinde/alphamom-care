import { useStore } from 'zustand';
import type { MainTab } from '../screens/DashboardScreen';
import type { Language } from '../i18n/translations';
import { createFields } from './useFields';
import { onSessionReset, sessionResource } from './resource';

const app = createFields({
  booting: true, lang: 'en' as Language, user: null as any,
  activeTab: 'home' as MainTab,
  medSubTab: 'today' as 'today' | 'list' | 'history' | 'family' | 'appointments',
  liveAlert: null as any, drawerOpen: false,
});
export const notificationStore = sessionResource<any[]>(rows => !rows.length);
onSessionReset(() => {
  const { booting, lang, user } = app.store.getState();
  app.store.setState({ ...app.store.getInitialState(), booting, lang, user }, true);
});
export const appActions = app.setters;
export function useAppStore() { return useStore(app.store); }
export function useAppLanguage() { return useStore(app.store, state => state.lang); }
