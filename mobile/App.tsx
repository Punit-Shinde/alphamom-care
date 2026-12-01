import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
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
      <SafeAreaProvider>
        <SafeAreaView style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.deepTeal} />
          <Text style={{ marginTop: 10, color: COLORS.deepTeal, fontWeight: '700' }}>
            AlphaMom Care
          </Text>
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  if (!user) {
    return (
      <SafeAreaProvider>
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

  const navItems: Array<{ key: MainTab; icon: keyof typeof Ionicons.glyphMap; labelKey: any }> = [
    { key: 'home', icon: 'home-outline', labelKey: 'tab_home' },
    { key: 'pregnancy', icon: 'heart-outline', labelKey: 'tab_pregnancy' },
    { key: 'medicines', icon: 'medkit-outline', labelKey: 'tab_medicines' },
    { key: 'children', icon: 'happy-outline', labelKey: 'tab_children' },
    { key: 'settings', icon: 'person-outline', labelKey: 'tab_settings' },
  ];

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.topHeader}>
        <Text style={styles.topTitle}>{t(lang, 'appName')}</Text>
        <Text style={styles.topSub}>{t(lang, 'tagline')}</Text>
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

      <View style={styles.bottomNav}>
        {navItems.map((item) => {
          const active = activeTab === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              onPress={() => setActiveTab(item.key)}
              style={styles.navBtn}
            >
              <Ionicons
                name={item.icon}
                size={21}
                color={active ? COLORS.deepTeal : COLORS.inkMuted}
              />
              <Text style={[styles.navText, active && styles.navTextActive]} numberOfLines={1}>
                {t(lang, item.labelKey)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
    </SafeAreaProvider>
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
  topSub: { fontSize: 11.5, color: COLORS.inkMuted, fontWeight: '600' },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  navBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  navText: { fontSize: 10.5, fontWeight: '600', color: COLORS.inkMuted },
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
