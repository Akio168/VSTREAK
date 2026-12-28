import type { ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { AppQueryClient } from '@/core/offline/AppQueryClient';
import { registerFileWriteDefaults } from '@/core/offline/files';
import { isOnline, serializePersistedClient, shouldPersistMutation } from '@/core/offline/persistOptions';
import { registerWriteDefaults } from '@/core/offline/writes';

const DAY_MS = 24 * 60 * 60 * 1000;
// Queued offline writes must survive a week away; gcTime must be at least the persist maxAge.
const WEEK_MS = 7 * DAY_MS;

export function createAppQueryClient(): QueryClient {
  const client = new AppQueryClient({
    defaultOptions: {
      queries: { gcTime: WEEK_MS, staleTime: 30_000, networkMode: 'offlineFirst', retry: 2 },
    },
  });
  registerWriteDefaults(client);
  registerFileWriteDefaults(client);
  return client;
}

export const queryClient = createAppQueryClient();
export const persister = createAsyncStoragePersister({ storage: AsyncStorage, serialize: serializePersistedClient });

// Tell TanStack Query about real connectivity so paused writes resume on reconnect.
onlineManager.setEventListener((setOnline) =>
  NetInfo.addEventListener((state) => setOnline(isOnline(state))),
);

export function OfflineProvider({ children }: { children: ReactNode }) {
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: WEEK_MS,
        buster: '1',
        dehydrateOptions: { shouldDehydrateMutation: shouldPersistMutation },
      }}
      onSuccess={() => {
        // Refetch once the queued writes have replayed, so queries show the server's state. Uploads are not waited for.
        void queryClient.resumePausedMutations().then(() => queryClient.invalidateQueries());
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
