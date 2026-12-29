import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { MutationObserver, QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import {
  PostgrestWriteError,
  type WriteRequest,
  WRITE_KEY,
  hasPostgresCode,
  registerWriteDefaults,
  upsertRecord,
  useWriteRecord,
} from '@/core/offline/writes';
import { useSyncStatus } from '@/core/offline/syncStatus';
import { supabase } from '@/core/supabase/client';

jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));

const upsert = jest.fn();
const from = supabase.from as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  upsert.mockResolvedValue({ error: null });
  from.mockReturnValue({ upsert });
  onlineManager.setOnline(true);
});

afterEach(() => onlineManager.setOnline(true));

// TanStack batches observer notifications on a 0ms timer; let them flush inside act().
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function setup() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity } } });
  registerWriteDefaults(client);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

test('upsertRecord upserts by id', async () => {
  await upsertRecord({ table: 'pr_records', row: { id: 'r1', reps: 5 } });
  expect(from).toHaveBeenCalledWith('pr_records');
  expect(upsert).toHaveBeenCalledWith({ id: 'r1', reps: 5 }, { onConflict: 'id' });
});

test('upsertRecord throws when Supabase returns an error', async () => {
  upsert.mockResolvedValue({ error: { message: 'nope' } });
  await expect(upsertRecord({ table: 't', row: { id: '1' } })).rejects.toThrow('nope');
});

test('writing the same id twice sends the same upsert key both times', async () => {
  const { wrapper } = setup();
  const { result } = await renderHook(() => useWriteRecord(), { wrapper });
  await act(async () => {
    await result.current.mutateAsync({ table: 't', row: { id: 'same', v: 1 } });
    await result.current.mutateAsync({ table: 't', row: { id: 'same', v: 1 } });
    await flush();
  });
  expect(upsert).toHaveBeenCalledTimes(2);
  expect(upsert.mock.calls[0][1]).toEqual({ onConflict: 'id' });
  expect(upsert.mock.calls[1][0].id).toBe('same');
});

test('a write made offline waits, then flushes once when back online', async () => {
  const { wrapper } = setup();
  onlineManager.setOnline(false);
  const { result } = await renderHook(() => ({ write: useWriteRecord(), sync: useSyncStatus() }), { wrapper });

  await act(async () => {
    result.current.write.mutate({ table: 't', row: { id: 'offline-1' } });
    await flush();
  });

  await waitFor(() => expect(result.current.sync).toEqual({ pending: 1, paused: 1 }), { timeout: 3000 });
  expect(upsert).not.toHaveBeenCalled();

  await act(async () => {
    onlineManager.setOnline(true);
    await flush();
  });
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1), { timeout: 3000 });
  await waitFor(() => expect(result.current.sync).toEqual({ pending: 0, paused: 0 }), { timeout: 3000 });
});

test('queued writes replay one at a time, in order', async () => {
  const { wrapper } = setup();
  onlineManager.setOnline(false);
  const releases: (() => void)[] = [];
  upsert.mockImplementation(() => new Promise((resolve) => releases.push(() => resolve({ error: null }))));
  const { result } = await renderHook(() => useWriteRecord(), { wrapper });

  await act(async () => {
    result.current.mutate({ table: 't', row: { id: 'first' } });
    await flush();
  });
  // A second hook instance, as another screen would hold, writing while the first is still queued.
  const second = await renderHook(() => useWriteRecord(), { wrapper });
  await act(async () => {
    second.result.current.mutate({ table: 't', row: { id: 'second' } });
    await flush();
  });

  await act(async () => {
    onlineManager.setOnline(true);
    await flush();
  });
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1), { timeout: 3000 });
  expect(upsert.mock.calls[0][0].id).toBe('first');
  await act(async () => {
    releases[0]();
    await flush();
  });
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2), { timeout: 3000 });
  expect(upsert.mock.calls[1][0].id).toBe('second');
  await act(async () => {
    releases[1]();
    await flush();
  });
});

test('upsertRecord keeps the PostgREST error code on the thrown error', async () => {
  upsert.mockResolvedValue({ error: { message: 'denied', code: '42501' } });
  const error = await upsertRecord({ table: 't', row: { id: '1' } }).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(PostgrestWriteError);
  expect((error as PostgrestWriteError).code).toBe('42501');
  expect(hasPostgresCode(error)).toBe(true);
  expect(hasPostgresCode(new Error('Failed to fetch'))).toBe(false);
});

describe('retry policy', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  function runWrite() {
    const client = new QueryClient({ defaultOptions: { mutations: { gcTime: Infinity }, queries: { gcTime: Infinity } } });
    registerWriteDefaults(client);
    void new MutationObserver<void, Error, WriteRequest>(client, { mutationKey: WRITE_KEY }).mutate({ table: 't', row: { id: 'r' } }).catch(() => undefined);
  }

  test('a coded Postgres error stops after the retry limit', async () => {
    upsert.mockResolvedValue({ error: { message: 'denied', code: '42501' } });
    runWrite();
    await jest.advanceTimersByTimeAsync(5 * 60_000);
    expect(upsert).toHaveBeenCalledTimes(4);
  });

  test('a codeless network error keeps retrying past the limit', async () => {
    upsert.mockResolvedValue({ error: { message: 'Failed to fetch', code: '' }, status: 0 });
    runWrite();
    await jest.advanceTimersByTimeAsync(5 * 60_000);
    expect(upsert.mock.calls.length).toBeGreaterThan(4);
  });
});

test('upsertRecord uses the default conflict key id', async () => {
  await upsertRecord({ table: 'gym_sets', row: { id: 'a', reps: 5 } });
  expect(upsert).toHaveBeenLastCalledWith({ id: 'a', reps: 5 }, { onConflict: 'id' });
});

test('upsertRecord uses a custom conflict key for tables without an id column', async () => {
  await upsertRecord({
    table: 'exercise_regions',
    row: { exercise_id: 'e1', region: 'chest', weight: 1 },
    onConflict: 'exercise_id,region',
  });
  expect(upsert).toHaveBeenLastCalledWith(
    { exercise_id: 'e1', region: 'chest', weight: 1 },
    { onConflict: 'exercise_id,region' },
  );
});

test('a write that must not change an existing row ignores duplicates', async () => {
  await upsertRecord({ table: 'xp_events', row: { id: 'x' }, onConflict: 'user_id,source,ref_id', ignoreDuplicates: true });
  expect(upsert).toHaveBeenLastCalledWith({ id: 'x' }, { onConflict: 'user_id,source,ref_id', ignoreDuplicates: true });
});
