import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { registerWriteDefaults } from '@/core/offline/writes';
import { bodyKeys } from '@/core/body/keys';
import { useBodyweightActions } from '@/core/body/useBodyweightActions';
import { supabase } from '@/core/supabase/client';
import type { BodyMeasurement } from '@/core/body/types';

jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC' } }) }));

const upsert = jest.fn();
const from = supabase.from as jest.Mock;
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const NOW = new Date('2026-12-21T08:00:00Z');

beforeEach(() => {
  jest.clearAllMocks();
  upsert.mockResolvedValue({ error: null, status: 201 });
  from.mockReturnValue({ upsert });
  onlineManager.setOnline(true);
});

function setup(cache?: BodyMeasurement[]) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity }, queries: { gcTime: Infinity } } });
  registerWriteDefaults(client);
  if (cache) client.setQueryData(bodyKeys.measurements('u1'), cache);
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

const existing: BodyMeasurement = { id: 'old', measuredAt: '2026-12-20T08:00:00.000Z', localDate: '2026-12-20', weightKg: 80 };

test('rejects an invalid weight without writing', async () => {
  const { wrapper } = setup([]);
  const { result } = await renderHook(() => useBodyweightActions({ now: () => NOW }), { wrapper });
  expect(result.current.addBodyweight(10)).toEqual({ ok: false, message: 'Bodyweight must be between 20 and 500 kg.' });
  await act(async () => flush());
  expect(upsert).not.toHaveBeenCalled();
});

test('adds a measurement: one upsert with the owner and local date, and the loaded cache updated', async () => {
  const { wrapper, client } = setup([existing]);
  const { result } = await renderHook(() => useBodyweightActions({ now: () => NOW }), { wrapper });
  let outcome: ReturnType<typeof result.current.addBodyweight> | undefined;
  await act(async () => {
    outcome = result.current.addBodyweight(79.5);
    await flush();
  });
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
  expect(from).toHaveBeenCalledWith('body_measurements');
  expect(upsert.mock.calls[0][0]).toMatchObject({
    user_id: 'u1',
    weight_kg: 79.5,
    measured_at: '2026-12-21T08:00:00.000Z',
    local_date: '2026-12-21',
  });
  expect(upsert.mock.calls[0][0]).not.toHaveProperty('deleted_at');
  expect(outcome).toMatchObject({ ok: true });
  expect(client.getQueryData<BodyMeasurement[]>(bodyKeys.measurements('u1'))).toHaveLength(2);
});

test('does not create a partial cache when the measurements have not loaded', async () => {
  const { wrapper, client } = setup(undefined);
  const { result } = await renderHook(() => useBodyweightActions({ now: () => NOW }), { wrapper });
  await act(async () => {
    result.current.addBodyweight(79.5);
    await flush();
  });
  expect(upsert).toHaveBeenCalledTimes(1);
  expect(client.getQueryData(bodyKeys.measurements('u1'))).toBeUndefined();
});

test('deleting soft-deletes the row and removes it from the cache', async () => {
  const { wrapper, client } = setup([existing]);
  const { result } = await renderHook(() => useBodyweightActions({ now: () => NOW }), { wrapper });
  await act(async () => {
    result.current.deleteBodyweight(existing);
    await flush();
  });
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
  expect(upsert.mock.calls[0][0]).toMatchObject({ id: 'old', user_id: 'u1', deleted_at: '2026-12-21T08:00:00.000Z' });
  expect(client.getQueryData<BodyMeasurement[]>(bodyKeys.measurements('u1'))).toEqual([]);
});

test('an in-flight fetch cannot overwrite the new measurement', async () => {
  const { wrapper, client } = setup([existing]);
  let resolveFetch: (v: BodyMeasurement[]) => void = () => undefined;
  const pending = client.fetchQuery({
    queryKey: bodyKeys.measurements('u1'),
    staleTime: 0,
    queryFn: () => new Promise<BodyMeasurement[]>((resolve) => (resolveFetch = resolve)),
  });
  pending.catch(() => undefined);
  const { result } = await renderHook(() => useBodyweightActions({ now: () => NOW }), { wrapper });
  await act(async () => {
    result.current.addBodyweight(79.5);
    await flush();
  });
  await act(async () => {
    resolveFetch([existing]);
    await flush();
  });
  expect(client.getQueryData<BodyMeasurement[]>(bodyKeys.measurements('u1'))).toHaveLength(2);
});
