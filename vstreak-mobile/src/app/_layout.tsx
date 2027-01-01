import { useEffect } from 'react';
import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import * as SystemUI from 'expo-system-ui';
import { useIsRestoring, useQueryClient } from '@tanstack/react-query';
import { loadAppearance } from '@/core/appearance';
import { AssistantProvider } from '@/core/assistant/AssistantProvider';
import { AuthProvider, useAuth } from '@/core/auth/AuthProvider';
import { setCalendarSwitch } from '@/core/calendar/calendarSwitch';
import { phoneCalendar } from '@/core/calendar/phoneCalendar';
import { clearLocalFiles } from '@/core/offline/clearLocalFiles';
import { clearUserData } from '@/core/offline/clearUserData';
import { OfflineProvider, persister } from '@/core/offline/OfflineProvider';
import { reminders } from '@/core/reminders/reminders';
import { registry } from '@/modules';
import { closeOptions } from '@/ui/formOptions';
import { headerOptions } from '@/ui/headerOptions';
import { fonts, useTheme } from '@/ui/theme';
import { useAppFonts } from '@/ui/useAppFonts';

// Keep the splash screen up until the stored session has been read and the font is loaded.
void SplashScreen.preventAutoHideAsync();

const assistantSources = registry.assistants();

// What the navigators write, such as header and tab labels. The family carries the weight.
const face = (fontFamily: string) => ({ fontFamily, fontWeight: 'normal' as const });
const navigationFonts = {
  regular: face(fonts.regular),
  medium: face(fonts.semibold),
  bold: face(fonts.semibold),
  heavy: face(fonts.bold),
};

function Gate() {
  const { status } = useAuth();
  const queryClient = useQueryClient();
  const isRestoring = useIsRestoring();
  const fontsReady = useAppFonts();
  const { scheme, colors } = useTheme();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...base,
    fonts: navigationFonts,
    colors: {
      ...base.colors,
      primary: colors.tint,
      background: colors.background,
      card: colors.background,
      text: colors.text,
      border: colors.separator,
    },
  };

  useEffect(() => {
    void loadAppearance();
  }, []);

  // Paint the window behind the app, so the keyboard and transitions do not flash.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.background);
  }, [colors.background]);

  useEffect(() => {
    if (status !== 'loading' && fontsReady) SplashScreen.hide();
  }, [status, fontsReady]);

  // Wipe cached data, local files and queued writes whenever nobody is signed in, but only after persisted
  // mutations have been restored, so a clear can never run before they hydrate.
  useEffect(() => {
    if (status === 'signedOut' && !isRestoring) clearUserData(queryClient, persister, clearLocalFiles).catch(() => {});
  }, [status, isRestoring, queryClient]);

  // The next person must not see the titles of these tasks.
  useEffect(() => {
    if (status !== 'signedOut') return;
    void reminders.cancelAll();
    setCalendarSwitch(false);
    void phoneCalendar.remove();
  }, [status]);

  // Nothing is drawn before the font, so that no text is first seen or measured in another.
  if (!fontsReady) return null;

  return (
    <ThemeProvider value={navigationTheme}>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Protected guard={status === 'signedIn'}>
          {/* It has no header; its title is what the back button of the screens above it says. */}
          <Stack.Screen name="(tabs)" options={{ title: 'Back' }} />
          <Stack.Screen
            name="body-stats"
            options={{
              headerShown: true,
              title: 'Body stats',
              ...headerOptions(colors),
            }}
          />
          <Stack.Screen
            name="currency"
            options={{
              headerShown: true,
              title: 'Currency',
              ...headerOptions(colors),
            }}
          />
          <Stack.Screen
            name="settings"
            options={{
              headerShown: true,
              title: 'Settings',
              ...headerOptions(colors),
            }}
          />
          <Stack.Screen
            name="assistant"
            options={{ presentation: 'modal', headerShown: true, ...closeOptions('Assistant'), ...headerOptions(colors) }}
          />
        </Stack.Protected>
        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    // Needed by every gesture in the app, such as turning the 3D body.
    <GestureHandlerRootView style={{ flex: 1 }}>
      <OfflineProvider>
        <AuthProvider>
          <AssistantProvider sources={assistantSources}>
            <Gate />
          </AssistantProvider>
        </AuthProvider>
      </OfflineProvider>
    </GestureHandlerRootView>
  );
}
