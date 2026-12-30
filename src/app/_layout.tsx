import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { DarkTheme, DefaultTheme, ThemeProvider, Stack, useNavigationContainerRef } from 'expo-router';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { clearPersistedCache, persistOptions, queryClient } from '@/lib/queries/client';
import { clearOfflineAttachments } from '@/lib/offlineFiles';
import { resetOfflinePrefetch, useOfflinePrefetch } from '@/lib/offlinePrefetch';
import { OfflineBanner } from '@/components/OfflineBanner';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import {
  useFonts,
  Nunito_400Regular,
  Nunito_500Medium,
  Nunito_600SemiBold,
  Nunito_700Bold,
  Nunito_800ExtraBold,
  Nunito_900Black,
} from '@expo-google-fonts/nunito';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { PreferencesProvider, usePreferences } from '@/context/PreferencesContext';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { DialogHost } from '@/components/ui/Dialog';
import { SideMenuHost } from '@/components/SideMenu';
import { AppLoader } from '@/components/ui/AppLoader';
import { fontFamilyFor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useEmailLanguageSync } from '@/hooks/use-email-language-sync';
import { useTranslation } from '@/localization';
import { listenForRecoveryLinks } from '@/lib/recoveryLink';
import { initSentry, navigationIntegration, Sentry, setSentryUser } from '@/lib/sentry';

initSentry();
SplashScreen.preventAutoHideAsync();
// Password reset links can arrive before any screen mounts (#52).
listenForRecoveryLinks();

function RootLayoutNav() {
  const { activeTheme, isReady, language, onboardingSeen, finishOnboarding } = usePreferences();
  const { session, isLoading } = useAuth();
  const theme = useTheme();
  const { t } = useTranslation();
  const userId = session?.user.id;
  const [fontsLoaded, fontError] = useFonts({
    // Icon fonts too (#117): loaded on first use otherwise, and in a dev build
    // that download from Metro crashed the app when the connection dropped.
    ...Ionicons.font,
    ...MaterialCommunityIcons.font,
    Nunito_400Regular,
    Nunito_500Medium,
    Nunito_600SemiBold,
    Nunito_700Bold,
    Nunito_800ExtraBold,
    Nunito_900Black,
  });
  useEmailLanguageSync(session, isReady ? language : null);

  // Never show one account's cached trips to the next account. Once we know
  // nobody is signed in, the copy kept for offline reading (#83) goes too:
  // the cache on the phone and the downloaded attachments.
  useEffect(() => {
    if (!isLoading && !userId) {
      queryClient.clear();
      void clearPersistedCache();
      clearOfflineAttachments();
      resetOfflinePrefetch();
    }
    setSentryUser(userId);
  }, [userId, isLoading]);

  // Someone already signed in knows the app; no tour after signing out (#89).
  useEffect(() => {
    if (isReady && userId && !onboardingSeen) finishOnboarding();
  }, [isReady, userId, onboardingSeen, finishOnboarding]);

  // Upcoming trips are loaded ahead for offline reading (#83).
  useOfflinePrefetch(userId);

  // Keep the native splash up until Nunito is ready (#67); if loading fails,
  // carry on with the system font rather than blocking the app.
  if (!fontsLoaded && !fontError) {
    return null;
  }

  if (isLoading || !isReady) {
    return <AppLoader />;
  }

  return (
    <ThemeProvider value={activeTheme === 'dark' ? DarkTheme : DefaultTheme}>
      {/* Follows the app's theme, which can differ from the phone's (#128). */}
      <StatusBar style={activeTheme === 'dark' ? 'light' : 'dark'} />
      <AnimatedSplashOverlay />
      {/* Pushed screens (trips, days, plans, maps) show a native header with a
          back button; auth and tab screens hide it. Screens set their own title. */}
      <Stack
        screenOptions={{
          headerShown: true,
          headerStyle: { backgroundColor: theme.background },
          headerTintColor: theme.primary,
          headerTitleStyle: { color: theme.text, fontFamily: fontFamilyFor(800) },
          headerShadowVisible: false,
          headerBackTitle: t('trip.back'),
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Protected guard={!session}>
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>

        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="profile" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="feedback" />
          <Stack.Screen name="weather" />
          <Stack.Screen name="trips/new" />
          <Stack.Screen name="trips/[id]" />
          <Stack.Screen name="trips/[id]/edit" />
          <Stack.Screen name="trips/[id]/members/index" />
          <Stack.Screen name="trips/[id]/members/invite" />
          <Stack.Screen name="trips/[id]/days/[dayId]" />
          <Stack.Screen name="trips/[id]/days/[dayId]/map" />
          <Stack.Screen name="trips/[id]/days/[dayId]/new-item" />
          <Stack.Screen name="trips/[id]/days/[dayId]/items/[itemId]/edit" />
          <Stack.Screen name="trips/[id]/reservations/new" />
          <Stack.Screen name="trips/[id]/reservations/[itemId]" />
          <Stack.Screen name="trips/[id]/ideas/new" />
          <Stack.Screen name="trips/[id]/ideas/[itemId]/edit" />
          <Stack.Screen name="trips/[id]/items/[itemId]/index" />
          <Stack.Screen name="trips/[id]/items/[itemId]/place" />
          <Stack.Screen name="trips/location-picker" />
          <Stack.Screen name="trips/stop-picker" />
          <Stack.Screen name="trips/[id]/today" />
        </Stack.Protected>

        {/* Opened from the password reset email; must work signed in or out (#52). */}
        <Stack.Screen name="reset-password" />
        {/* Invite links (#82); signed out it keeps the link for after sign-in. */}
        <Stack.Screen name="join/[token]" />
      </Stack>
      <OfflineBanner />
      {session ? <SideMenuHost /> : null}
      <DialogHost />
    </ThemeProvider>
  );
}

function RootLayout() {
  // Lets Sentry name screens after routes (#36).
  const navigationRef = useNavigationContainerRef();
  useEffect(() => {
    if (navigationRef) navigationIntegration.registerNavigationContainer(navigationRef);
  }, [navigationRef]);

  return (
    <GestureHandlerRootView style={styles.root}>
      {/* The cache is restored from the phone first, so the app opens offline (#83). */}
      <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
        <PreferencesProvider>
          <AuthProvider>
            <RootLayoutNav />
          </AuthProvider>
        </PreferencesProvider>
      </PersistQueryClientProvider>
    </GestureHandlerRootView>
  );
}

export default Sentry.wrap(RootLayout);

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
