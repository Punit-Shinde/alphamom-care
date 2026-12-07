import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  Modal,
  Platform,
  ScrollView,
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
import {
  PublicSans_400Regular,
  PublicSans_600SemiBold,
  PublicSans_700Bold,
  PublicSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/public-sans';
import { Ionicons } from '@expo/vector-icons';
import { PaperProvider } from 'react-native-paper';
import {
  apiRequest,
  clearAuthToken,
  isAuthError,
  getAuthToken,
  getStoredLanguage,
  setStoredLanguage,
} from './src/api/client';
import { AlphaMomLoader, AlphaMomLogo, ILLUSTRATIONS, PillBadge } from './src/components/CommonUI';
import {
  formatLocalizedNotification,
  LanguageContext,
  t,
  translateCategoryLabel,
  type Language,
} from './src/i18n/translations';
import { DateTimePrefsProvider, useDateTimePrefs } from './src/preferences/dateTimePrefs';
import { AuthScreen } from './src/screens/AuthScreen';
import { ChildCareScreen } from './src/screens/ChildCareScreen';
import { DashboardScreen, type MainTab } from './src/screens/DashboardScreen';
import { FertilityScreen } from './src/screens/FertilityScreen';
import { MedicineScreen } from './src/screens/MedicineScreen';
import { PharmacyContactScreen } from './src/screens/PharmacyContactScreen';
import { PregnancyIvfScreen } from './src/screens/PregnancyIvfScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import {
  initializeNotifications,
  registerNotificationResponseListener,
  triggerWebOrFallbackToast,
} from './src/services/localNotifications';
import { COLORS, FONT_FAMILY, PAPER_THEME, SHADOWS } from './src/theme';


export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    PublicSans_400Regular,
    PublicSans_600SemiBold,
    PublicSans_700Bold,
    PublicSans_800ExtraBold,
  });
  const [booting, setBooting] = useState(true);
  const [lang, setLang] = useState<Language>('en');
  const [user, setUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [medSubTab, setMedSubTab] = useState<'today' | 'list' | 'history' | 'family'>('today');
  const [liveAlert, setLiveAlert] = useState<any>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    (async () => {
      try {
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
          } catch (err) {
            // Only a rejected token ends the session; a network error or timeout keeps it
            if (isAuthError(err)) {
              await clearAuthToken();
            }
          }
        }
      } finally {
        setBooting(false);
      }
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

  const refreshNotifications = useCallback(async () => {
    try {
      await apiRequest('/notifications/tick', { method: 'POST', body: {} });
      const res = await apiRequest<{ notifications: any[] }>('/notifications');
      const list = res.notifications || [];
      setNotifications(list);
      const unread = list.find((n) => n.status !== 'read');
      if (unread) {
        setLiveAlert(unread);
        const loc = formatLocalizedNotification(
          unread,
          lang,
          (v) => String(v || ''),
          (tm) => String(tm || '')
        );
        triggerWebOrFallbackToast(loc.title, loc.body);
      }
    } catch {
      // ignore transient network errors
    }
  }, [lang]);

  // Load notifications immediately and poll every 30s when signed in
  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setLiveAlert(null);
      return;
    }
    void refreshNotifications();
    const timer = setInterval(() => {
      void refreshNotifications();
    }, 30_000);
    return () => clearInterval(timer);
  }, [user, refreshNotifications]);

  const handleChangeLang = async (next: Language) => {
    setLang(next);
    await setStoredLanguage(next);
  };

  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <PaperProvider
        theme={PAPER_THEME}
        settings={{
          icon: ({ name, color, size, direction }) => (
            <Ionicons
              name={name as any}
              size={size}
              color={color}
              style={{ transform: [{ scaleX: direction === 'rtl' ? -1 : 1 }] }}
            />
          ),
        }}
      >
        <DateTimePrefsProvider>
          <LanguageContext.Provider value={lang}>
          {booting || (!fontsLoaded && !fontError) ? (
            <View style={styles.center}>
              <AlphaMomLoader label="AlphaMom Care" showText={false} />
            </View>
          ) : !user ? (
            <>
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
            </>
          ) : (
            <MainAppShell
              lang={lang}
              user={user}
              activeTab={activeTab}
              medSubTab={medSubTab}
              liveAlert={liveAlert}
              notifications={notifications}
              drawerOpen={drawerOpen}
              setDrawerOpen={setDrawerOpen}
              refreshNotifications={refreshNotifications}
              setActiveTab={setActiveTab}
              setMedSubTab={setMedSubTab}
              setLiveAlert={setLiveAlert}
              handleChangeLang={handleChangeLang}
              setUser={setUser}
            />
          )}
          </LanguageContext.Provider>
        </DateTimePrefsProvider>
      </PaperProvider>
    </SafeAreaProvider>
  );
}

function MainAppShell({
  lang,
  user,
  activeTab,
  medSubTab,
  liveAlert,
  notifications,
  drawerOpen,
  setDrawerOpen,
  refreshNotifications,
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
  notifications: any[];
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  refreshNotifications: () => Promise<void>;
  setActiveTab: (t: MainTab) => void;
  setMedSubTab: (s: 'today' | 'list' | 'history' | 'family') => void;
  setLiveAlert: (a: any) => void;
  handleChangeLang: (l: Language) => void;
  setUser: (u: any) => void;
}) {
  const insets = useSafeAreaInsets();
  const { formatDate, formatTime, formatDateTime } = useDateTimePrefs();
  const topInset = insets.top > 0 ? insets.top : Platform.OS === 'android' ? 28 : 0;
  const bottomInset = insets.bottom > 0 ? insets.bottom : Platform.OS === 'android' ? 16 : 8;
  const unreadCount = notifications.filter((n) => n.status !== 'read').length;
  const [pharmacyOpen, setPharmacyOpen] = useState(false);
  const drawerWidth = Dimensions.get('window').width;
  const slideAnim = useRef(new Animated.Value(drawerWidth)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (drawerOpen) {
      slideAnim.setValue(drawerWidth);
      fadeAnim.setValue(0);
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [drawerOpen, slideAnim, fadeAnim, drawerWidth]);

  const closeDrawer = () => {
    Animated.parallel([
      Animated.timing(slideAnim, {
        toValue: drawerWidth,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => setDrawerOpen(false));
  };

  const markRead = async (id: string) => {
    try {
      await apiRequest(`/notifications/${id}/read`, { method: 'POST' });
      await refreshNotifications();
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    const unread = notifications.filter((n) => n.status !== 'read');
    for (const n of unread) {
      try {
        await apiRequest(`/notifications/${n.id}/read`, { method: 'POST' });
      } catch {
        // ignore
      }
    }
    setLiveAlert(null);
    await refreshNotifications();
  };

  const navItems: Array<{
    key: MainTab;
    icon: keyof typeof Ionicons.glyphMap;
    activeIcon: keyof typeof Ionicons.glyphMap;
    labelKey: any;
  }> = [
    { key: 'home', icon: 'home-outline', activeIcon: 'home', labelKey: 'tab_home' },
    { key: 'fertility', icon: 'calendar-outline', activeIcon: 'calendar', labelKey: 'tab_fertility' },
    { key: 'pregnancy', icon: 'heart-outline', activeIcon: 'heart', labelKey: 'tab_pregnancy' },
    { key: 'medicines', icon: 'medkit-outline', activeIcon: 'medkit', labelKey: 'tab_medicines' },
    { key: 'children', icon: 'happy-outline', activeIcon: 'happy', labelKey: 'tab_children' },
    { key: 'settings', icon: 'person-outline', activeIcon: 'person', labelKey: 'tab_settings' },
  ];

  return (
    <View style={[styles.container, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      <StatusBar style="dark" />
      <View style={[styles.topHeader, { paddingTop: topInset + 10 }]}>
        <View style={styles.headerBrand}>
          <AlphaMomLogo size={42} variant="mark" />
          <View style={styles.headerTitles}>
            <Text style={styles.topTitle} numberOfLines={1}>{t(lang, 'appName')}</Text>
            <Text style={styles.topSub} numberOfLines={1}>{t(lang, 'tagline')}</Text>
          </View>
        </View>
        <TouchableOpacity
          onPress={() => {
            void refreshNotifications();
            setDrawerOpen(true);
          }}
          style={styles.bellBtn}
        >
          <Ionicons name="notifications-outline" size={23} color={COLORS.deepTeal} />
          {unreadCount > 0 ? (
            <View style={styles.badgeDot}>
              <Text style={styles.badgeDotText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
            </View>
          ) : null}
        </TouchableOpacity>
      </View>

      {liveAlert ? (() => {
        const locAlert = formatLocalizedNotification(liveAlert, lang, formatDate, formatTime);
        return (
          <View style={styles.liveBanner}>
            <View style={{ flex: 1 }}>
              <Text style={styles.liveBannerTitle}>{locAlert.title}</Text>
              <Text style={styles.liveBannerBody}>{locAlert.body}</Text>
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
              <Text style={{ color: COLORS.deepTeal, fontWeight: '800', fontSize: 12 }}>{t(lang, 'ok')}</Text>
            </TouchableOpacity>
          </View>
        );
      })() : null}

      <View style={{ flex: 1 }}>
        {pharmacyOpen ? (
          <PharmacyContactScreen lang={lang} onBack={() => setPharmacyOpen(false)} />
        ) : activeTab === 'home' ? (
          <DashboardScreen
            lang={lang}
            user={user}
            onNavigateTab={(tab) => {
              setPharmacyOpen(false);
              setActiveTab(tab);
            }}
            onOpenMedicineSubTab={(sub) => {
              setPharmacyOpen(false);
              setMedSubTab(sub);
            }}
            onOpenPharmacy={() => setPharmacyOpen(true)}
          />
        ) : activeTab === 'fertility' ? (
          <FertilityScreen lang={lang} />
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
            onLoggedOut={() => {
              setPharmacyOpen(false);
              setUser(null);
            }}
            onOpenPharmacy={() => setPharmacyOpen(true)}
          />
        )}
      </View>

      <View style={[styles.bottomNav, { paddingBottom: bottomInset }]}>
        {navItems.map((item) => {
          const active = !pharmacyOpen && activeTab === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              onPress={() => {
                setPharmacyOpen(false);
                setActiveTab(item.key);
              }}
              style={styles.navBtn}
            >
              <Ionicons
                name={active ? item.activeIcon : item.icon}
                size={21}
                color={active ? COLORS.deepTeal : COLORS.inkMuted}
              />
              <Text
                style={[styles.navText, active && styles.navTextActive]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {t(lang, item.labelKey)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* NOTIFICATION DRAWER (SLIDES FROM RIGHT) */}
      <Modal
        visible={drawerOpen}
        animationType="none"
        transparent
        statusBarTranslucent
        onRequestClose={closeDrawer}
      >
        <Animated.View style={[styles.drawerOverlay, { opacity: fadeAnim }]}>
          <Animated.View
            style={[
              styles.drawerSheet,
              {
                paddingTop: topInset + 14,
                paddingBottom: bottomInset + 14,
                transform: [{ translateX: slideAnim }],
              },
            ]}
          >
            <View style={styles.drawerHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.drawerTitle}>{t(lang, 'notificationsTitle')} ({notifications.length})</Text>
                <Text style={styles.drawerSub}>
                  {unreadCount > 0 ? `${unreadCount} ${t(lang, 'unreadSuffix')}` : t(lang, 'allCaughtUp')}
                </Text>
              </View>
              {unreadCount > 0 ? (
                <TouchableOpacity onPress={markAllRead} style={styles.markAllBtn}>
                  <Text style={styles.markAllText}>{t(lang, 'markAllRead')}</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity onPress={closeDrawer} style={styles.drawerCloseBtn}>
                <Ionicons name="close" size={22} color={COLORS.ink} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
              {notifications.length === 0 ? (
                <View style={styles.drawerEmptyWrap}>
                  <Image source={ILLUSTRATIONS.heroMotherBaby} style={styles.drawerEmptyIllus} resizeMode="cover" />
                  <Text style={styles.drawerEmpty}>{t(lang, 'noNotificationsYet')}</Text>
                </View>
              ) : (
                notifications.map((n) => {
                  const isUnread = n.status !== 'read';
                  const rawCat = String(n.category || 'alert').toUpperCase();
                  const catLabel = translateCategoryLabel(lang, n.category);
                  const locN = formatLocalizedNotification(n, lang, formatDate, formatTime);
                  return (
                    <TouchableOpacity
                      key={n.id}
                      onPress={() => {
                        if (isUnread) void markRead(n.id);
                      }}
                      style={[styles.drawerItem, isUnread && styles.drawerItemUnread]}
                    >
                      <Image source={notificationIllustration(n.category)} style={styles.drawerItemIllus} resizeMode="cover" />
                      <View style={{ flex: 1 }}>
                        <View style={styles.drawerItemTop}>
                          <PillBadge
                            label={catLabel}
                            tone={rawCat === 'MEDICINE' ? 'teal' : rawCat === 'VACCINATION' ? 'peach' : 'pink'}
                          />
                          <Text style={styles.drawerTime}>
                            {n.created_at ? formatDateTime(String(n.created_at)) : ''}
                          </Text>
                        </View>
                        <Text style={styles.drawerItemTitle}>{locN.title}</Text>
                        <Text style={styles.drawerItemBody}>{locN.body}</Text>
                        {isUnread ? <Text style={styles.unreadHint}>{t(lang, 'tapToMarkRead')}</Text> : null}
                      </View>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>

            <TouchableOpacity
              activeOpacity={0.82}
              onPress={() => {
                closeDrawer();
                setPharmacyOpen(true);
              }}
              style={styles.drawerPharmacyBtn}
            >
              <Image source={ILLUSTRATIONS.pharmacy} style={styles.drawerPharmacyIllus} resizeMode="cover" />
              <View style={{ flex: 1 }}>
                <Text style={styles.drawerPharmacyLabel}>{t(lang, 'yourPharmacyTitle')}</Text>
                <Text style={styles.drawerPharmacyTitle}>S.K. Pharma</Text>
                <Text style={styles.drawerPharmacySub} numberOfLines={1}>{t(lang, 'yourPharmacySub')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
            </TouchableOpacity>
          </Animated.View>
        </Animated.View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.cream },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.cream },
  topHeader: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    zIndex: 10,
    ...SHADOWS.z20,
  },
  headerBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerTitles: {
    flex: 1,
    justifyContent: 'center',
  },
  topTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 17.5, color: COLORS.deepTeal },
  topSub: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11.5, color: COLORS.inkMuted, marginTop: 1 },
  bellBtn: {
    padding: 8,
    backgroundColor: COLORS.softAqua,
    borderRadius: 999,
    position: 'relative',
  },
  badgeDot: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: COLORS.danger,
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeDotText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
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
    gap: 2,
    paddingVertical: 2,
    paddingHorizontal: 1,
  },
  navText: { fontFamily: FONT_FAMILY.semiBold, fontSize: 10, color: COLORS.inkMuted, textAlign: 'center' },
  navTextActive: { color: COLORS.deepTeal, fontFamily: FONT_FAMILY.extraBold },
  drawerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(30,52,59,0.45)',
    flexDirection: 'row',
  },
  drawerSheet: {
    flex: 1,
    width: '100%',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    marginBottom: 10,
  },
  drawerTitle: { fontSize: 18, fontWeight: '800', color: COLORS.ink },
  drawerSub: { fontSize: 12, color: COLORS.inkMuted, marginTop: 2 },
  markAllBtn: {
    backgroundColor: COLORS.softAqua,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  markAllText: { fontSize: 11.5, fontWeight: '700', color: COLORS.deepTeal },
  drawerCloseBtn: { padding: 6 },
  drawerEmpty: { textAlign: 'center', color: COLORS.inkMuted, marginTop: 14, fontSize: 14 },
  drawerEmptyWrap: { alignItems: 'center', marginTop: 40 },
  drawerEmptyIllus: { width: 140, height: 140, borderRadius: 70, backgroundColor: COLORS.softAqua },
  drawerItemIllus: { width: 52, height: 52, borderRadius: 14, backgroundColor: COLORS.softAqua },
  drawerItem: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: COLORS.cream,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  drawerItemUnread: {
    backgroundColor: '#F2FBF9',
    borderColor: COLORS.aquaBorder,
  },
  drawerItemTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  drawerTime: { fontSize: 11, color: COLORS.inkMuted },
  drawerItemTitle: { fontSize: 14, fontWeight: '700', color: COLORS.ink },
  drawerItemBody: { fontSize: 12.5, color: COLORS.inkMuted, marginTop: 3, lineHeight: 18 },
  unreadHint: { fontSize: 11, color: COLORS.deepTeal, fontWeight: '700', marginTop: 5 },
  drawerPharmacyBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 14,
    backgroundColor: '#F2FBF9',
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
  },
  drawerPharmacyIllus: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: COLORS.softAqua,
  },
  drawerPharmacyLabel: { fontFamily: FONT_FAMILY.semiBold, fontSize: 11, color: COLORS.inkMuted },
  drawerPharmacyTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 14.5, color: COLORS.deepTeal },
  drawerPharmacySub: { fontFamily: FONT_FAMILY.regular, fontSize: 11.5, color: COLORS.inkMuted, marginTop: 1 },
  liveBanner: {
    backgroundColor: '#EEF8F6',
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

/** Picks the illustration shown beside a notification, by its category. */
function notificationIllustration(category?: string) {
  switch (String(category || '').toLowerCase()) {
    case 'medicine':
      return ILLUSTRATIONS.medicine;
    case 'vaccination':
      return ILLUSTRATIONS.childCare;
    case 'appointment':
      return ILLUSTRATIONS.doctorAvatar;
    case 'family':
      return ILLUSTRATIONS.familyCare;
    case 'pregnancy':
      return ILLUSTRATIONS.pregnancy;
    case 'fertility':
    case 'period':
      return ILLUSTRATIONS.period;
    default:
      return ILLUSTRATIONS.heroMotherBaby;
  }
}
