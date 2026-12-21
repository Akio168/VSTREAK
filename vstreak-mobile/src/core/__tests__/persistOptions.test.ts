import { MutationObserver, QueryClient, dehydrate, hydrate, onlineManager } from '@tanstack/react-query';
import type { PersistedClient } from '@tanstack/react-query-persist-client';
import { isOnline, markPendingWritesPaused, serializePersistedClient, shouldPersistMutation } from '@/core/offline/persistOptions';
import { WRITE_KEY, registerWriteDefaults, type WriteRequest } from '@/core/offline/writes';
import { supabase } from '@/core/supabase/client';

jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));

const upsert = jest.fn();
const from = supabase.from as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  from.mockReturnValue({ upsert });
  onlineManager.setOnline(true);
});

const newClient = () => {
  const client = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity }, queries: { gcTime: Infinity } } });
  registerWriteDefaults(client);
  return client;
};
const write = (client: QueryClient, id: string) =>
  void new MutationObserver<void, Error, WriteRequest>(client, { mutationKey: WRITE_KEY })
    .mutate({ table: 't', row: { id } })
    .catch(() => undefined);
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

test('isOnline treats Wi-Fi without internet as offline', () => {
  expect(isOnline({ isConnected: true, isInternetReachable: true })).toBe(true);
  expect(isOnline({ isConnected: true, isInternetReachable: null })).toBe(true);
  expect(isOnline({ isConnected: true, isInternetReachable: false })).toBe(false);
  expect(isOnline({ isConnected: false, isInternetReachable: false })).toBe(false);
  expect(isOnline({ isConnected: null, isInternetReachable: null })).toBe(false);
});

test('a write that was running or waiting at kill time survives a restart and replays in order', async () => {
  const before = newClient();
  // The first write is in flight and never settles; the second waits behind it on the shared scope.
  upsert.mockImplementation(() => new Promise(() => undefined));
  write(before, 'session');
  await flush();
  write(before, 'set');
  await flush();
  expect(upsert).toHaveBeenCalledTimes(1);
  const states = before.getMutationCache().getAll().map((m) => ({ paused: m.state.isPaused, status: m.state.status }));
  expect(states).toEqual([
    { paused: false, status: 'pending' },
    { paused: true, status: 'pending' },
  ]);

  const persisted: PersistedClient = {
    timestamp: Date.now(),
    buster: '1',
    clientState: dehydrate(before, { shouldDehydrateMutation: shouldPersistMutation }),
  };
  const stored = serializePersistedClient(persisted);
  // Serializing must not touch the live mutations.
  expect(before.getMutationCache().getAll()[0].state.isPaused).toBe(false);

  const after = newClient();
  hydrate(after, (JSON.parse(stored) as PersistedClient).clientState);
  expect(after.getMutationCache().getAll()).toHaveLength(2);
  upsert.mockReset();
  upsert.mockResolvedValue({ error: null });
  await after.resumePausedMutations();
  expect(upsert.mock.calls.map((c) => c[0].id)).toEqual(['session', 'set']);
});

test('shouldPersistMutation keeps pending writes only', async () => {
  const client = newClient();
  upsert.mockResolvedValue({ error: null });
  write(client, 'done');
  await flush();
  upsert.mockImplementation(() => new Promise(() => undefined));
  write(client, 'stuck');
  await flush();
  const [done, stuck] = client.getMutationCache().getAll();
  expect(shouldPersistMutation(done)).toBe(false);
  expect(shouldPersistMutation(stuck)).toBe(true);
});

test('markPendingWritesPaused leaves other mutations and the input untouched', () => {
  const input: PersistedClient = {
    timestamp: 1,
    buster: '1',
    clientState: {
      queries: [],
      mutations: [
        { mutationKey: ['write'], state: { status: 'pending', isPaused: false } as never },
        { mutationKey: ['other'], state: { status: 'pending', isPaused: false } as never },
      ],
    },
  };
  const out = markPendingWritesPaused(input);
  expect(out.clientState.mutations.map((m) => m.state.isPaused)).toEqual([true, false]);
  expect(input.clientState.mutations[0].state.isPaused).toBe(false);
});
