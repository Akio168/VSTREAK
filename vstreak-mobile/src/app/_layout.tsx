import { useEffect } from 'react';
import { SplashScreen, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useIsRestoring, useQueryClient } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '@/core/auth/AuthProvider';
import { clearUserData } from '@/core/offline/clearUserData';
import { OfflineProvider, persister } from '@/core/offline/OfflineProvider';
import { theme } from '@/ui/theme';

// Keep the splash screen up until the stored session has been read.
void SplashScreen.preventAutoHideAsync();

function Gate() {
  const { status } = useAuth();
  const queryClient = useQueryClient();
  const isRestoring = useIsRestoring();

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hide();
  }, [status]);

  // Wipe cached data and queued writes whenever nobody is signed in, but only after persisted
  // mutations have been restored, so a clear can never run before they hydrate.
  useEffect(() => {
    if (status === 'signedOut' && !isRestoring) clearUserData(queryClient, persister).catch(() => {});
  }, [status, isRestoring, queryClient]);

  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }}>
        <Stack.Protected guard={status === 'signedIn'}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="body-stats"
            options={{
              headerShown: true,
              title: 'Body stats',
              headerStyle: { backgroundColor: theme.colors.background },
              headerTintColor: theme.colors.text,
            }}
          />
        </Stack.Protected>
        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <OfflineProvider>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </OfflineProvider>
  );
}
