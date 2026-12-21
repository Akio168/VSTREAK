import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { registerWriteDefaults } from '@/core/offline/writes';
import { gymKeys } from '@/modules/gym/keys';
import { useSetActions } from '@/modules/gym/hooks/useSetActions';
import { supabase } from '@/core/supabase/client';
import type { GymSet } from '@/modules/gym/types';

jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));

const upsert = jest.fn();
const from = supabase.from as jest.Mock;
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const existing: GymSet = {
  id: 's1',
  sessionId: 'sess',
  exerciseId: 'bench',
  weightKg: 100,
  reps: 5,
  isWarmup: false,
  performedAt: '2026-12-22T10:00:00.000Z',
  localDate: '2026-12-22',
  createdAt: '2026-12-22T10:00:00.000Z',
};

beforeEach(() => {
  jest.clearAllMocks();
  upsert.mockResolvedValue({ error: null });
  from.mockReturnValue({ upsert });
  onlineManager.setOnline(true);
});

function setup() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity }, queries: { gcTime: Infinity } } });
  registerWriteDefaults(client);
  client.setQueryData(gymKeys.history('u1'), [existing]);
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

test('editSet updates the cache and upserts the full row with the owner id', async () => {
  const { client, wrapper } = setup();
  const { result } = await renderHook(() => useSetActions({ now: () => new Date('2026-12-23T00:00:00Z') }), { wrapper });
  await act(async () => {
    result.current.editSet(existing, { weightKg: 102.5, reps: 4, isWarmup: true });
    await flush();
  });
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
  expect(from).toHaveBeenCalledWith('gym_sets');
  expect(upsert.mock.calls[0][0]).toMatchObject({ id: 's1', user_id: 'u1', weight_kg: 102.5, reps: 4, is_warmup: true, session_id: 'sess', exercise_id: 'bench' });
  expect(upsert.mock.calls[0][0]).not.toHaveProperty('deleted_at');
  expect(client.getQueryData<GymSet[]>(gymKeys.history('u1'))![0]).toMatchObject({ weightKg: 102.5, reps: 4, isWarmup: true });
});

test('deleteSet removes the set from the cache and upserts it with deleted_at', async () => {
  const { client, wrapper } = setup();
  const { result } = await renderHook(() => useSetActions({ now: () => new Date('2026-12-23T00:00:00Z') }), { wrapper });
  await act(async () => {
    result.current.deleteSet(existing);
    await flush();
  });
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
  expect(upsert.mock.calls[0][0]).toMatchObject({ id: 's1', user_id: 'u1', deleted_at: '2026-12-23T00:00:00.000Z' });
  expect(client.getQueryData<GymSet[]>(gymKeys.history('u1'))).toEqual([]);
});

test('edit and delete leave an unloaded history cache untouched but still write', async () => {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity }, queries: { gcTime: Infinity } } });
  registerWriteDefaults(client);
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  const { result } = await renderHook(() => useSetActions({ now: () => new Date('2026-12-23T00:00:00Z') }), { wrapper });
  await act(async () => {
    result.current.editSet(existing, { weightKg: 102.5, reps: 4, isWarmup: true });
    result.current.deleteSet(existing);
    await flush();
  });
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
  expect(upsert.mock.calls[0][0]).toMatchObject({ id: 's1', weight_kg: 102.5 });
  expect(upsert.mock.calls[1][0]).toMatchObject({ id: 's1', deleted_at: '2026-12-23T00:00:00.000Z' });
  expect(client.getQueryData(gymKeys.history('u1'))).toBeUndefined();
});

function pendingHistoryFetch(client: QueryClient) {
  let resolveFetch: (rows: GymSet[]) => void = () => undefined;
  const pending = client
    .fetchQuery({
      queryKey: gymKeys.history('u1'),
      queryFn: () => new Promise<GymSet[]>((resolve) => (resolveFetch = resolve)),
      staleTime: 0,
    })
    .catch(() => undefined);
  return { pending, resolve: (rows: GymSet[]) => resolveFetch(rows) };
}

test('a history fetch that resolves after an edit does not overwrite the edit', async () => {
  const { client, wrapper } = setup();
  const fetch = pendingHistoryFetch(client);
  const { result } = await renderHook(() => useSetActions(), { wrapper });
  await act(async () => {
    result.current.editSet(existing, { weightKg: 110, reps: 5, isWarmup: false });
    await flush();
  });
  await act(async () => {
    fetch.resolve([existing]);
    await fetch.pending;
    await flush();
  });
  expect(client.getQueryData<GymSet[]>(gymKeys.history('u1'))![0].weightKg).toBe(110);
});

test('a history fetch that resolves after a delete does not bring the set back', async () => {
  const { client, wrapper } = setup();
  const fetch = pendingHistoryFetch(client);
  const { result } = await renderHook(() => useSetActions(), { wrapper });
  await act(async () => {
    result.current.deleteSet(existing);
    await flush();
  });
  await act(async () => {
    fetch.resolve([existing]);
    await fetch.pending;
    await flush();
  });
  expect(client.getQueryData<GymSet[]>(gymKeys.history('u1'))).toEqual([]);
});
