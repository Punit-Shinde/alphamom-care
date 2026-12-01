import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  initialWindowMetrics,
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import {
  apiRequest,
  clearAuthToken,
  getAuthToken,
  getStoredLanguage,
  setStoredLanguage,
} from './src/api/client';
import { t, type Language } from './src/i18n/translations';
import { AuthScreen } from './src/screens/AuthScreen';
import { ChildCareScreen } from './src/screens/ChildCareScreen';
import { DashboardScreen, type MainTab } from './src/screens/DashboardScreen';
import { MedicineScreen } from './src/screens/MedicineScreen';
import { PregnancyIvfScreen } from './src/screens/PregnancyIvfScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import {
  initializeNotifications,
  registerNotificationResponseListener,
  triggerWebOrFallbackToast,
} from './src/services/localNotifications';
import { COLORS } from './src/theme';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [lang, setLang] = useState<Language>('en');
  const [user, setUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [medSubTab, setMedSubTab] = useState<'today' | 'list' | 'history' | 'family'>('today');
  const [liveAlert, setLiveAlert] = useState<any>(null);

  useEffect(() => {
    (async () => {
      const savedLang = await getStoredLanguage();
      setLang(savedLang);
      initializeNotifications().catch(() => {});

      const token = await getAuthToken();
      if (token) {
        try {
          const res = await apiRequest<{ user: any }>('/account/profile');
          setUser(res.user);
          if (res.user?.language) {
            setLang(res.user.language);
            await setStoredLanguage(res.user.language);
          }
        } catch {
          await clearAuthToken();
        }
      }
      setBooting(false);
    })();

    const removeListener = registerNotificationResponseListener(async (doseId, action) => {
      try {
        await apiRequest(`/medicines/doses/${doseId}/action`, {
          method: 'POST',
          body: { action, snoozeMinutes: 15 },
        });
      } catch {
        // ignore if offline or logged out
      }
    });
    return removeListener;
  }, []);

  // Poll backend notification tick every 30s when signed in for live Web/in-app alerts
  useEffect(() => {
    if (!user) return;
    const checkLiveAlerts = async () => {
      try {
        await apiRequest('/notifications/tick', { method: 'POST', body: {} });
        const res = await apiRequest<{ notifications: any[] }>('/notifications');
        const unread = (res.notifications || []).find((n) => n.status !== 'read');
        if (unread) {
          setLiveAlert(unread);
          triggerWebOrFallbackToast(unread.title, unread.body);
        }
      } catch {
        // ignore transient network errors
      }
    };
    const timer = setInterval(checkLiveAlerts, 30_000);
    return () => clearInterval(timer);
  }, [user]);

  const handleChangeLang = async (next: Language) => {
    setLang(next);
    await setStoredLanguage(next);
  };

  if (booting) {
    return (
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.deepTeal} />
          <Text style={{ marginTop: 10, color: COLORS.deepTeal, fontWeight: '700' }}>
            AlphaMom Care
          </Text>
        </View>
      </SafeAreaProvider>
    );
  }

  if (!user) {
    return (
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <StatusBar style="dark" />
        <AuthScreen
          lang={lang}
          onChangeLang={handleChangeLang}
          onAuthenticated={(u) => {
            setUser(u);
            if (u.language) handleChangeLang(u.language);
            setActiveTab('home');
          }}
        />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <MainAppShell
        lang={lang}
        user={user}
        activeTab={activeTab}
        medSubTab={medSubTab}
        liveAlert={liveAlert}
        setActiveTab={setActiveTab}
        setMedSubTab={setMedSubTab}
        setLiveAlert={setLiveAlert}
        handleChangeLang={handleChangeLang}
        setUser={setUser}
      />
    </SafeAreaProvider>
  );
}

function MainAppShell({
  lang,
  user,
  activeTab,
  medSubTab,
  liveAlert,
  setActiveTab,
  setMedSubTab,
  setLiveAlert,
  handleChangeLang,
  setUser,
}: {
  lang: Language;
  user: any;
  activeTab: MainTab;
  medSubTab: 'today' | 'list' | 'history' | 'family';
  liveAlert: any;
  setActiveTab: (t: MainTab) => void;
  setMedSubTab: (s: 'today' | 'list' | 'history' | 'family') => void;
  setLiveAlert: (a: any) => void;
  handleChangeLang: (l: Language) => void;
  setUser: (u: any) => void;
}) {
  const insets = useSafeAreaInsets();
  const topInset = insets.top > 0 ? insets.top : Platform.OS === 'android' ? 28 : 0;
  const bottomInset = insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 16 : 8;

  const navItems: Array<{
    key: MainTab;
    icon: keyof typeof Ionicons.glyphMap;
    activeIcon: keyof typeof Ionicons.glyphMap;
    labelKey: any;
  }> = [
    { key: 'home', icon: 'home-outline', activeIcon: 'home', labelKey: 'tab_home' },
    { key: 'pregnancy', icon: 'heart-outline', activeIcon: 'heart', labelKey: 'tab_pregnancy' },
    { key: 'medicines', icon: 'medkit-outline', activeIcon: 'medkit', labelKey: 'tab_medicines' },
    { key: 'children', icon: 'happy-outline', activeIcon: 'happy', labelKey: 'tab_children' },
    { key: 'settings', icon: 'person-outline', activeIcon: 'person', labelKey: 'tab_settings' },
  ];

  return (
    <View style={[styles.container, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      <StatusBar style="dark" />
      <View style={[styles.topHeader, { paddingTop: topInset + 10 }]}>
        <Text style={styles.topTitle}>{t(lang, 'appName')}</Text>
        <Text style={styles.topSub} numberOfLines={1}>{t(lang, 'tagline')}</Text>
      </View>

      {liveAlert ? (
        <View style={styles.liveBanner}>
          <View style={{ flex: 1 }}>
            <Text style={styles.liveBannerTitle}>{liveAlert.title}</Text>
            <Text style={styles.liveBannerBody}>{liveAlert.body}</Text>
          </View>
          <TouchableOpacity
            onPress={async () => {
              try {
                await apiRequest(`/notifications/${liveAlert.id}/read`, { method: 'POST' });
              } catch {
                // ignore
              }
              setLiveAlert(null);
            }}
            style={styles.liveClose}
          >
            <Text style={{ color: COLORS.deepTeal, fontWeight: '800', fontSize: 12 }}>OK</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={{ flex: 1 }}>
        {activeTab === 'home' ? (
          <DashboardScreen
            lang={lang}
            user={user}
            onNavigateTab={setActiveTab}
            onOpenMedicineSubTab={setMedSubTab}
          />
        ) : activeTab === 'pregnancy' ? (
          <PregnancyIvfScreen lang={lang} />
        ) : activeTab === 'medicines' ? (
          <MedicineScreen lang={lang} initialSubTab={medSubTab} />
        ) : activeTab === 'children' ? (
          <ChildCareScreen lang={lang} />
        ) : (
          <SettingsScreen
            lang={lang}
            user={user}
            onChangeLang={handleChangeLang}
            onUserUpdated={setUser}
            onLoggedOut={() => setUser(null)}
          />
        )}
      </View>

      <View style={[styles.bottomNav, { paddingBottom: bottomInset }]}>
        {navItems.map((item) => {
          const active = activeTab === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              onPress={() => setActiveTab(item.key)}
              style={[styles.navBtn, active && styles.navBtnActive]}
            >
              <Ionicons
                name={active ? item.activeIcon : item.icon}
                size={26}
                color={active ? COLORS.deepTeal : COLORS.inkMuted}
              />
              <Text style={[styles.navText, active && styles.navTextActive]} numberOfLines={1}>
                {t(lang, item.labelKey)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.cream },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.cream },
  topHeader: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topTitle: { fontSize: 17, fontWeight: '800', color: COLORS.deepTeal },
  topSub: { fontSize: 11.5, color: COLORS.inkMuted, fontWeight: '600', flexShrink: 1, marginLeft: 8, textAlign: 'right' },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 8,
    paddingHorizontal: 4,
  },
  navBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 6,
    borderRadius: 12,
    marginHorizontal: 2,
  },
  navBtnActive: {
    backgroundColor: COLORS.softAqua,
  },
  navText: { fontSize: 11.5, fontWeight: '600', color: COLORS.inkMuted },
  navTextActive: { color: COLORS.deepTeal, fontWeight: '800' },
  liveBanner: {
    backgroundColor: '#E1F5F2',
    borderBottomWidth: 1,
    borderBottomColor: '#B7E4DF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  liveBannerTitle: { fontSize: 13, fontWeight: '800', color: '#2B6E70' },
  liveBannerBody: { fontSize: 12, color: '#1E343B', marginTop: 2 },
  liveClose: { backgroundColor: '#FFFFFF', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
});
