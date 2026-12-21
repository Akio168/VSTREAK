import type { ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { QueryClient, onlineManager } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { registerWriteDefaults } from '@/core/offline/writes';

const DAY_MS = 24 * 60 * 60 * 1000;

export function createAppQueryClient(): QueryClient {
  const client = new QueryClient({
    defaultOptions: {
      queries: { gcTime: DAY_MS, staleTime: 30_000, networkMode: 'offlineFirst', retry: 2 },
    },
  });
  registerWriteDefaults(client);
  return client;
}

export const queryClient = createAppQueryClient();
export const persister = createAsyncStoragePersister({ storage: AsyncStorage });

// Tell TanStack Query about real connectivity so paused writes resume on reconnect.
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((state) => setOnline(!!state.isConnected)),
);

export function OfflineProvider({ children }: { children: ReactNode }) {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{ persister, maxAge: DAY_MS, buster: '1' }}
      onSuccess={() => {
        void queryClient.resumePausedMutations();
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
