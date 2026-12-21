import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { registerWriteDefaults, upsertRecord, useWriteRecord } from '@/core/offline/writes';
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
