import { CareBotButton } from './src/components/ai/CareBotButton';
import { HealthInsightsScreen } from './src/screens/HealthInsightsScreen';
import { setAiState, useAiState } from './src/ai/store';
import { CareChatSheet } from './src/components/ai/CareChatSheet';
import { BotPlayground } from './src/components/ai/BotPlayground';
import { initModelRuntime } from './src/ai/model/modelRuntime';
import { countUnreadAlerts, initBotFlagSync } from './src/ai/botFlags';
import { NotificationDetailDialog, type NotificationTarget } from './src/components/NotificationDetailDialog';
import { invalidateHealthSnapshot } from './src/ai/tools/snapshot';
import { clearInsightsCache } from './src/ai/useInsights';
import { clearChatHistory } from './src/ai/chat/history';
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
  getAuthToken,
  getCachedUser,
  isAuthError,
  setCachedUser,
  getStoredLanguage,
  setStoredLanguage,
} from './src/api/client';
import { AlphaMomLoader, AlphaMomLogo, DialogHeader, FormModal, ILLUSTRATIONS, PillBadge, PrimaryButton, useKeyboardHeight } from './src/components/CommonUI';
import { ProfileAvatar } from './src/components/AvatarMedia';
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
import { PHARMACY_INFO } from './src/constants/pharmacy';
import { PregnancyIvfScreen } from './src/screens/PregnancyIvfScreen';
import { getNotificationPrefs } from './src/preferences/notificationPrefs';
import { clearTabSessionState } from './src/preferences/tabSessionState';
import { SettingsScreen } from './src/screens/SettingsScreen';
import {
  initializeNotifications,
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
  const [user, setUserState] = useState<any>(null);
  const setUser = useCallback((u: any) => {
    setUserState(u);
    void setCachedUser(u);
  }, []);
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [medSubTab, setMedSubTab] = useState<'today' | 'list' | 'history' | 'family' | 'appointments'>('today');
  const [liveAlert, setLiveAlert] = useState<any>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const savedLang = await getStoredLanguage();
        setLang(savedLang);
        void getNotificationPrefs();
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
            // Only a rejected token ends the session; on a network error or timeout the app
            // opens with the last loaded profile
            if (isAuthError(err)) {
              await clearAuthToken();
              await setCachedUser(null);
            } else {
              setUserState(await getCachedUser());
            }
          }
        }
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  // The header bot shows its alert face only while action-needed notifications are unread
  useEffect(() => {
    setAiState({ unreadAlerts: countUnreadAlerts(notifications) });
  }, [notifications]);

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
  medSubTab: 'today' | 'list' | 'history' | 'family' | 'appointments';
  liveAlert: any;
  notifications: any[];
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  refreshNotifications: () => Promise<void>;
  setActiveTab: (t: MainTab) => void;
  setMedSubTab: (s: 'today' | 'list' | 'history' | 'family' | 'appointments') => void;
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
  const insightsOpen = useAiState((s) => s.insightsOpen);
  const playgroundOpen = useAiState((s) => s.playgroundOpen);
  useEffect(() => {
    initModelRuntime();
    initBotFlagSync();
  }, []);
  const [homeResetKey, setHomeResetKey] = useState(0);
  const [medResetKey, setMedResetKey] = useState(0);
  const [medShortcutSeq, setMedShortcutSeq] = useState(0);
  const openAllMedicines = () => {
    setPharmacyOpen(false);
    setAiState({ insightsOpen: false });
    setMedSubTab('list');
    setMedShortcutSeq((s) => s + 1);
    setActiveTab('medicines');
  };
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

  const [openNotif, setOpenNotif] = useState<any | null>(null);
  const [confirmMarkAll, setConfirmMarkAll] = useState(false);
  const openNotification = (n: any) => {
    setOpenNotif(n);
    if (n.status !== 'read') void markRead(n.id);
    if (liveAlert?.id === n.id) setLiveAlert(null);
  };
  const goToNotificationTarget = (target: NotificationTarget) => {
    setOpenNotif(null);
    if (drawerOpen) closeDrawer();
    setPharmacyOpen(false);
    setAiState({ insightsOpen: false });
    if (target.tab === 'medicines') {
      setMedSubTab(target.sub);
      setMedShortcutSeq((s) => s + 1);
    }
    setActiveTab(target.tab);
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
    { key: 'fertility', icon: 'flower-outline', activeIcon: 'flower', labelKey: 'tab_fertility' },
    { key: 'pregnancy', icon: 'heart-outline', activeIcon: 'heart', labelKey: 'tab_pregnancy' },
    { key: 'children', icon: 'happy-outline', activeIcon: 'happy', labelKey: 'nav_children' },
    { key: 'medicines', icon: 'medkit-outline', activeIcon: 'medkit', labelKey: 'tab_medicines' },
  ];

  const accountActive = !pharmacyOpen && activeTab === 'settings';

  // The nav floats over the page, so it steps aside while typing in a form
  const hideDock = useKeyboardHeight() > 0;

  return (
    <View style={[styles.container, { paddingLeft: insets.left, paddingRight: insets.right }]}>
      <StatusBar style="dark" />
      <View style={[styles.topHeader, { paddingTop: topInset + 10 }]}>
        <View style={styles.headerBrand}>
          <AlphaMomLogo size={36} variant="mark" />
          <View style={styles.headerTitles}>
            <Text style={styles.topTitle} numberOfLines={1}>{t(lang, 'appName')}</Text>
            <Text style={styles.topSub} numberOfLines={1}>{t(lang, 'tagline')}</Text>
          </View>
        </View>
        <View style={styles.headerActions}>
          <CareBotButton lang={lang} />
          <TouchableOpacity
            onPress={() => {
              void refreshNotifications();
              setDrawerOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={t(lang, 'notificationsTitle')}
            style={styles.bellBtn}
          >
            <Ionicons name="notifications-outline" size={22} color={COLORS.deepTeal} />
            {unreadCount > 0 ? (
              <View style={styles.badgeDot}>
                <Text style={styles.badgeDotText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              setPharmacyOpen(false);
              setAiState({ insightsOpen: false });
              setActiveTab('settings');
            }}
            accessibilityRole="button"
            accessibilityLabel={t(lang, 'tab_settings')}
            style={[styles.profileBtn, accountActive && styles.profileBtnActive]}
          >
            {user?.avatarUrl ? (
              <ProfileAvatar
                value={user.avatarUrl}
                size={38}
                borderRadius={19}
                fallback={ILLUSTRATIONS.heroMotherBaby}
              />
            ) : (
              <Ionicons
                name={accountActive ? 'person' : 'person-outline'}
                size={20}
                color={accountActive ? '#FFFFFF' : COLORS.deepTeal}
              />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {liveAlert ? (() => {
        const locAlert = formatLocalizedNotification(liveAlert, lang, formatDate, formatTime);
        return (
          <View style={styles.liveBanner}>
            <TouchableOpacity style={{ flex: 1 }} activeOpacity={0.8} onPress={() => openNotification(liveAlert)}>
              <Text style={styles.liveBannerTitle}>{locAlert.title}</Text>
              <Text style={styles.liveBannerBody}>{locAlert.body}</Text>
            </TouchableOpacity>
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
        {insightsOpen ? (
          <HealthInsightsScreen lang={lang} onBack={() => setAiState({ insightsOpen: false })} />
        ) : pharmacyOpen ? (
          <PharmacyContactScreen
            lang={lang}
            parentBreadcrumb={
              activeTab === 'settings'
                ? t(lang, 'tab_settings')
                : activeTab === 'medicines'
                  ? t(lang, 'bcMedicines')
                  : t(lang, 'tab_home')
            }
            onBack={() => setPharmacyOpen(false)}
          />
        ) : activeTab === 'home' ? (
          <DashboardScreen
            lang={lang}
            user={user}
            homeResetKey={homeResetKey}
            onNavigateTab={(tab) => {
              setPharmacyOpen(false);
              setAiState({ insightsOpen: false });
              setActiveTab(tab);
            }}
            onOpenMedicineSubTab={(sub) => {
              setPharmacyOpen(false);
              setAiState({ insightsOpen: false });
              setMedSubTab(sub);
              setMedShortcutSeq((s) => s + 1);
            }}
            onOpenPharmacy={() => setPharmacyOpen(true)}
            onJourneySynced={(journey) => {
              if (user && user.activeJourney !== journey) {
                setUser({ ...user, activeJourney: journey });
              }
            }}
          />
        ) : activeTab === 'fertility' ? (
          <FertilityScreen lang={lang} onManageMedicines={openAllMedicines} />
        ) : activeTab === 'pregnancy' ? (
          <PregnancyIvfScreen lang={lang} activeJourney={user?.activeJourney} onManageMedicines={openAllMedicines} />
        ) : activeTab === 'medicines' ? (
          <MedicineScreen
            lang={lang}
            initialSubTab={medSubTab}
            medShortcutSeq={medShortcutSeq}
            medResetKey={medResetKey}
            activeJourney={user?.activeJourney}
            onOpenPharmacy={() => setPharmacyOpen(true)}
          />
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
              setAiState({ insightsOpen: false });
              clearTabSessionState();
              // Analytics caches hold the previous user's records.
              invalidateHealthSnapshot();
              clearInsightsCache();
              void clearChatHistory();
              setAiState({ chatOpen: false, insightsOpen: false, playgroundOpen: false, seedPrompt: null });
              setUser(null);
            }}
            onOpenPharmacy={() => setPharmacyOpen(true)}
          />
        )}
      </View>

      <CareChatSheet lang={lang} />
      <BotPlayground
        lang={lang}
        visible={playgroundOpen}
        onClose={() => setAiState({ playgroundOpen: false })}
      />

      {/* The nav floats over the page with no strip of background behind it; pages leave
          NAV_CLEARANCE of space at the bottom so their last item scrolls clear. */}
      <View style={[styles.bottomDock, hideDock && { display: 'none' }]} pointerEvents="box-none">
      <View style={[styles.bottomNav, { marginBottom: bottomInset }]}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.bottomNavContent}
        >
          {navItems.map((item) => {
            const active = !pharmacyOpen && activeTab === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                onPress={() => {
                  setPharmacyOpen(false);
                  setAiState({ insightsOpen: false });
                  if (item.key === 'home' && activeTab === 'home') {
                    setHomeResetKey((k) => k + 1);
                  }
                  if (item.key === 'medicines' && activeTab === 'medicines') {
                    setMedSubTab('today');
                    setMedResetKey((k) => k + 1);
                  }
                  setActiveTab(item.key);
                }}
                style={styles.navBtn}
                accessibilityRole="button"
                accessibilityLabel={t(lang, item.labelKey)}
                accessibilityState={{ selected: active }}
              >
                {/* Icons only; the active tab gets a soft circle since there is no label */}
                <View style={[styles.navIconWrap, active && styles.navIconActive]}>
                  <Ionicons
                    name={active ? item.activeIcon : item.icon}
                    size={22}
                    color={active ? COLORS.deepTeal : COLORS.inkMuted}
                  />
                </View>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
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
                <TouchableOpacity onPress={() => setConfirmMarkAll(true)} style={styles.markAllBtn}>
                  <Text style={styles.markAllText}>{t(lang, 'markAllRead')}</Text>
                </TouchableOpacity>
              ) : null}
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
                      onPress={() => openNotification(n)}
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
                <Text style={styles.drawerPharmacyTitle}>{PHARMACY_INFO.storeName}</Text>
                <Text style={styles.drawerPharmacySub} numberOfLines={1}>{t(lang, 'yourPharmacySub')}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={COLORS.deepTeal} />
            </TouchableOpacity>
            <View style={styles.drawerFooter}>
              <PrimaryButton label={t(lang, 'close')} tone="cancel" onPress={closeDrawer} />
            </View>
          </Animated.View>
        </Animated.View>
      </Modal>

      {/* A plain Modal (not a Paper Portal) so it shows above the notification drawer's Modal. */}
      <FormModal
        visible={confirmMarkAll}
        onRequestClose={() => setConfirmMarkAll(false)}
        header={<DialogHeader title={t(lang, 'markAllReadConfirmTitle')} />}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setConfirmMarkAll(false)} style={{ flex: 1 }} />
            <PrimaryButton
              label={t(lang, 'markAllReadConfirmBtn')}
              onPress={async () => {
                await markAllRead();
                setConfirmMarkAll(false);
              }}
              style={{ flex: 1 }}
            />
          </View>
        }
      >
        <Text style={[styles.drawerItemBody, { fontSize: 14, lineHeight: 21, color: COLORS.ink }]}>{t(lang, 'markAllReadConfirmMsg').replace('{n}', String(unreadCount))}</Text>
      </FormModal>

      <NotificationDetailDialog
        lang={lang}
        notification={openNotif}
        onClose={() => setOpenNotif(null)}
        onOpen={goToNotificationTarget}
        onChanged={refreshNotifications}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.appBg },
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  bellBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.softAqua,
    borderRadius: 20,
    position: 'relative',
  },
  profileBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.softAqua,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.aquaBorder,
    overflow: 'hidden',
  },
  profileBtnActive: {
    backgroundColor: COLORS.deepTeal,
    borderColor: COLORS.deepTeal,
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
  bottomDock: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bottomNav: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 30,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#0F2A2E',
    shadowOpacity: 0.12,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  bottomNavContent: {
    flexGrow: 1,
    flexDirection: 'row',
    paddingHorizontal: 6,
  },
  navBtn: {
    flexGrow: 1,
    flexShrink: 0,
    minWidth: 56,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  // Fixed size that never shrinks, so the active background is always a full circle
  navIconWrap: {
    width: 44,
    height: 44,
    minHeight: 44,
    flexShrink: 0,
    borderRadius: 999,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navIconActive: { backgroundColor: COLORS.softAqua },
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
  drawerFooter: {
    marginTop: 10,
    paddingTop: 8,
  },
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
    default:
      return ILLUSTRATIONS.heroMotherBaby;
  }
}
