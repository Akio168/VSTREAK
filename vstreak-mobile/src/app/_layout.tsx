import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useQueryClient } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '@/core/auth/AuthProvider';
import { clearUserData } from '@/core/offline/clearUserData';
import { OfflineProvider, persister } from '@/core/offline/OfflineProvider';
import { theme } from '@/ui/theme';

function Gate() {
  const { status } = useAuth();
  const queryClient = useQueryClient();

  // Wipe cached data and queued writes whenever nobody is signed in.
  useEffect(() => {
    if (status === 'signedOut') void clearUserData(queryClient, persister);
  }, [status, queryClient]);

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background, justifyContent: 'center' }}>
        <ActivityIndicator color={theme.colors.accent} />
      </View>
    );
  }

  const signedIn = status === 'signedIn';
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }}>
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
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
