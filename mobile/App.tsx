import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  initialWindowMetrics,
  SafeAreaProvider,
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
import { setApiLanguage } from './src/api/client';
import { AlphaMomLoader, AppAlertHost } from './src/components/CommonUI';
import { LanguageContext } from './src/i18n/translations';
import { DateTimePrefsProvider } from './src/preferences/dateTimePrefs';
import { AuthScreen } from './src/screens/AuthScreen';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import { MainAppShell } from './src/shell/MainAppShell';
import { useAppBootstrap } from './src/shell/useAppBootstrap';
import { COLORS, PAPER_THEME } from './src/theme';

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    PublicSans_400Regular,
    PublicSans_600SemiBold,
    PublicSans_700Bold,
    PublicSans_800ExtraBold,
  });
  const {
    booting,
    lang,
    user,
    setUser,
    activeTab,
    setActiveTab,
    medSubTab,
    setMedSubTab,
    liveAlert,
    setLiveAlert,
    notifications,
    drawerOpen,
    setDrawerOpen,
    refreshNotifications,
    handleChangeLang,
  } = useAppBootstrap();
  // Errors made on the phone are shown in the app's language
  useEffect(() => setApiLanguage(lang), [lang]);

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
              <StatusBar style="light" />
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
          ) : user.onboardingCompleted === false ? (
            // New account (or one whose onboarding is not done): stage, setup, child, then the app.
            // Gated on the saved user, never on the /active-mode fallback (which reports done).
            <OnboardingScreen
              lang={lang}
              user={user}
              onDone={(u) => {
                setUser(u);
                setActiveTab('home');
              }}
            />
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
          {/* App-styled replacement for system alerts (showAppAlert) */}
          <AppAlertHost />
          </LanguageContext.Provider>
        </DateTimePrefsProvider>
      </PaperProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.appBg },
});
