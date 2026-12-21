import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { registerWriteDefaults } from '@/core/offline/writes';
import { gymKeys } from '@/modules/gym/keys';
import { useLogSet } from '@/modules/gym/hooks/useLogSet';
import { supabase } from '@/core/supabase/client';
import type { Exercise, GymSession, GymSet } from '@/modules/gym/types';

jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC', weight_unit: 'kg' } }) }));

const upsert = jest.fn();
const from = supabase.from as jest.Mock;

const bench: Exercise = { id: 'bench', userId: null, slug: 'bench', name: 'Bench', equipment: 'free_weight', kind: 'weighted' };
const NOW = new Date('2026-12-22T10:00:00Z');
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  jest.clearAllMocks();
  upsert.mockResolvedValue({ error: null });
  from.mockReturnValue({ upsert });
  onlineManager.setOnline(true);
});

function setup(history?: GymSet[], sessions: GymSession[] = []) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity }, queries: { gcTime: Infinity } } });
  registerWriteDefaults(client);
  if (history) client.setQueryData(gymKeys.history('u1'), history);
  client.setQueryData(gymKeys.sessions('u1'), sessions);
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

const aSet = (over: Partial<GymSet>): GymSet => ({
  id: 'old',
  sessionId: 'sess-old',
  exerciseId: 'bench',
  weightKg: 100,
  reps: 5,
  isWarmup: false,
  performedAt: '2026-12-20T10:00:00.000Z',
  localDate: '2026-12-20',
  createdAt: '2026-12-20T10:00:00.000Z',
  ...over,
});

test('rejects invalid input without writing anything', async () => {
  const { wrapper } = setup([]);
  const { result } = await renderHook(() => useLogSet({ now: () => NOW }), { wrapper });
  const res = result.current({ exercise: bench, weightKg: null, reps: 5, isWarmup: false });
  expect(res).toEqual({ ok: false, message: 'Enter a weight above 0.' });
  await act(async () => flush());
  expect(upsert).not.toHaveBeenCalled();
});

test('creates a session then the set, in that order, with the owner id on both rows', async () => {
  const { wrapper, client } = setup([]);
  const { result } = await renderHook(() => useLogSet({ now: () => NOW }), { wrapper });
  let res: ReturnType<typeof result.current> | undefined;
  await act(async () => {
    res = result.current({ exercise: bench, weightKg: 100, reps: 5, isWarmup: false });
    await flush();
  });
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
  expect(from.mock.calls.map((c) => c[0])).toEqual(['workout_sessions', 'gym_sets']);
  expect(upsert.mock.calls[0][0]).toMatchObject({ user_id: 'u1', mode: 'auto', local_date: '2026-12-22' });
  expect(upsert.mock.calls[1][0]).toMatchObject({
    user_id: 'u1',
    exercise_id: 'bench',
    weight_kg: 100,
    reps: 5,
    is_warmup: false,
    local_date: '2026-12-22',
    performed_at: '2026-12-22T10:00:00.000Z',
  });
  expect(upsert.mock.calls[1][0].session_id).toBe(upsert.mock.calls[0][0].id);
  expect(res).toMatchObject({ ok: true });
  expect(client.getQueryData<GymSet[]>(gymKeys.history('u1'))).toHaveLength(1);
  expect(client.getQueryData<GymSession[]>(gymKeys.sessions('u1'))).toHaveLength(1);
});

test('reports a first log for the first set of an exercise', async () => {
  const { wrapper } = setup([]);
  const { result } = await renderHook(() => useLogSet({ now: () => NOW }), { wrapper });
  let res: ReturnType<typeof result.current> | undefined;
  await act(async () => {
    res = result.current({ exercise: bench, weightKg: 100, reps: 5, isWarmup: false });
    await flush();
  });
  expect(res).toMatchObject({ ok: true, analysis: { first: true, prs: [] } });
});

test('reports PRs against the cached history', async () => {
  const { wrapper } = setup([aSet({})]);
  const { result } = await renderHook(() => useLogSet({ now: () => NOW }), { wrapper });
  let res: ReturnType<typeof result.current> | undefined;
  await act(async () => {
    res = result.current({ exercise: bench, weightKg: 105, reps: 5, isWarmup: false });
    await flush();
  });
  expect(res && res.ok && res.analysis?.prs.map((p) => p.kind).sort()).toEqual(['e1rm', 'rep_max']);
});

test('analysis is null when the history has not loaded', async () => {
  const { wrapper } = setup(undefined);
  const { result } = await renderHook(() => useLogSet({ now: () => NOW }), { wrapper });
  let res: ReturnType<typeof result.current> | undefined;
  await act(async () => {
    res = result.current({ exercise: bench, weightKg: 100, reps: 5, isWarmup: false });
    await flush();
  });
  expect(res).toMatchObject({ ok: true, analysis: null });
});

test('joins the recent auto session and extends its end instead of creating another', async () => {
  const session: GymSession = {
    id: 'sess-1',
    localDate: '2026-12-22',
    startedAt: '2026-12-22T09:30:00.000Z',
    endedAt: '2026-12-22T09:30:00.000Z',
    mode: 'auto',
    caloriesKcal: null,
    caloriesSource: null,
  };
  const { wrapper } = setup([], [session]);
  const { result } = await renderHook(() => useLogSet({ now: () => NOW }), { wrapper });
  await act(async () => {
    result.current({ exercise: bench, weightKg: 100, reps: 5, isWarmup: false });
    await flush();
  });
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
  expect(upsert.mock.calls[0][0]).toMatchObject({ id: 'sess-1', ended_at: '2026-12-22T10:00:00.000Z' });
  expect(upsert.mock.calls[0][0]).not.toHaveProperty('calories_kcal');
  expect(upsert.mock.calls[1][0].session_id).toBe('sess-1');
});

test('after a gap of three hours or more a new session is created', async () => {
  const session: GymSession = {
    id: 'sess-1',
    localDate: '2026-12-22',
    startedAt: '2026-12-22T05:00:00.000Z',
    endedAt: '2026-12-22T05:00:00.000Z',
    mode: 'auto',
    caloriesKcal: null,
    caloriesSource: null,
  };
  const { wrapper, client } = setup([], [session]);
  const { result } = await renderHook(() => useLogSet({ now: () => NOW }), { wrapper });
  await act(async () => {
    result.current({ exercise: bench, weightKg: 100, reps: 5, isWarmup: false });
    await flush();
  });
  expect(client.getQueryData<GymSession[]>(gymKeys.sessions('u1'))).toHaveLength(2);
});

test('while offline the writes wait and nothing is lost', async () => {
  const { wrapper } = setup([]);
  onlineManager.setOnline(false);
  const { result } = await renderHook(() => useLogSet({ now: () => NOW }), { wrapper });
  let res: ReturnType<typeof result.current> | undefined;
  await act(async () => {
    res = result.current({ exercise: bench, weightKg: 100, reps: 5, isWarmup: false });
    await flush();
  });
  expect(res).toMatchObject({ ok: true });
  expect(upsert).not.toHaveBeenCalled();
  await act(async () => {
    onlineManager.setOnline(true);
    await flush();
  });
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
  expect(from.mock.calls.map((c) => c[0])).toEqual(['workout_sessions', 'gym_sets']);
});

test('logging twice before the history has loaded keeps the analysis null and the history cache untouched', async () => {
  const { wrapper, client } = setup(undefined);
  const { result } = await renderHook(() => useLogSet({ now: () => NOW }), { wrapper });
  const results: Array<ReturnType<typeof result.current>> = [];
  await act(async () => {
    results.push(result.current({ exercise: bench, weightKg: 100, reps: 5, isWarmup: false }));
    await flush();
  });
  await act(async () => {
    results.push(result.current({ exercise: bench, weightKg: 105, reps: 5, isWarmup: false }));
    await flush();
  });
  expect(results[0]).toMatchObject({ ok: true, analysis: null });
  expect(results[1]).toMatchObject({ ok: true, analysis: null });
  expect(client.getQueryData(gymKeys.history('u1'))).toBeUndefined();
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(4));
  // The second log joins the first log's auto session, which is re-written (end extended) before its set.
  expect(from.mock.calls.map((c) => c[0])).toEqual(['workout_sessions', 'gym_sets', 'workout_sessions', 'gym_sets']);
  expect(upsert.mock.calls[2][0].id).toBe(upsert.mock.calls[0][0].id);
  expect(upsert.mock.calls[3][0].session_id).toBe(upsert.mock.calls[1][0].session_id);
});

test('a history fetch that resolves after a log does not overwrite the optimistic set', async () => {
  const old = aSet({});
  const { wrapper, client } = setup([old]);
  let resolveFetch: (rows: GymSet[]) => void = () => undefined;
  const pending = client
    .fetchQuery({
      queryKey: gymKeys.history('u1'),
      queryFn: () => new Promise<GymSet[]>((resolve) => (resolveFetch = resolve)),
      staleTime: 0,
    })
    .catch(() => undefined);
  const { result } = await renderHook(() => useLogSet({ now: () => NOW }), { wrapper });
  await act(async () => {
    result.current({ exercise: bench, weightKg: 100, reps: 5, isWarmup: false });
    await flush();
  });
  expect(client.getQueryData<GymSet[]>(gymKeys.history('u1'))).toHaveLength(2);
  await act(async () => {
    resolveFetch([old]);
    await pending;
    await flush();
  });
  expect(client.getQueryData<GymSet[]>(gymKeys.history('u1'))).toHaveLength(2);
});

test('the cached set belongs to the cached session and keeps the warm-up flag through to the row', async () => {
  const { wrapper, client } = setup([]);
  const { result } = await renderHook(() => useLogSet({ now: () => NOW }), { wrapper });
  await act(async () => {
    result.current({ exercise: bench, weightKg: 60, reps: 8, isWarmup: true });
    await flush();
  });
  await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
  const cachedSet = client.getQueryData<GymSet[]>(gymKeys.history('u1'))![0];
  const cachedSession = client.getQueryData<GymSession[]>(gymKeys.sessions('u1'))![0];
  expect(cachedSet.sessionId).toBe(cachedSession.id);
  expect(cachedSet.isWarmup).toBe(true);
  expect(upsert.mock.calls[1][0]).toMatchObject({ is_warmup: true });
});
