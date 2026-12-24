import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { registerWriteDefaults } from '@/core/offline/writes';
import { gymKeys } from '@/modules/gym/keys';
import { useWorkout } from '@/modules/gym/hooks/useWorkout';
import { supabase } from '@/core/supabase/client';
import type { GymSession, GymSet } from '@/modules/gym/types';

jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC' } }) }));

const upsert = jest.fn();
const from = supabase.from as jest.Mock;
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const NOW = new Date('2026-12-21T12:00:00.000Z');

beforeEach(() => {
  jest.clearAllMocks();
  upsert.mockResolvedValue({ error: null, status: 201 });
  from.mockReturnValue({ upsert });
  onlineManager.setOnline(true);
});

function setup(sessions?: GymSession[], history?: GymSet[]) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity }, queries: { gcTime: Infinity } } });
  registerWriteDefaults(client);
  if (sessions) client.setQueryData(gymKeys.sessions('u1'), sessions);
  if (history) client.setQueryData(gymKeys.history('u1'), history);
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

const open = (over: Partial<GymSession> = {}): GymSession => ({
  id: 'w1',
  localDate: '2026-12-21',
  startedAt: '2026-12-21T10:00:00.000Z',
  endedAt: null,
  mode: 'manual',
  caloriesKcal: null,
  caloriesSource: null,
  ...over,
});

const aSet = (sessionId: string, performedAt = '2026-12-21T10:30:00.000Z'): GymSet => ({
  id: `s-${sessionId}`,
  sessionId,
  exerciseId: 'e1',
  weightKg: 100,
  reps: 5,
  isWarmup: false,
  performedAt,
  localDate: '2026-12-21',
  createdAt: performedAt,
});

describe('start', () => {
  test('creates a manual session with the owner and writes it, even when sessions are not loaded', async () => {
    const { wrapper, client } = setup(undefined, []);
    const { result } = await renderHook(() => useWorkout({ now: () => NOW }), { wrapper });
    let outcome: ReturnType<typeof result.current.start> | undefined;
    await act(async () => {
      outcome = result.current.start();
      await flush();
    });
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
    expect(from).toHaveBeenCalledWith('workout_sessions');
    expect(upsert.mock.calls[0][0]).toMatchObject({
      user_id: 'u1',
      mode: 'manual',
      ended_at: null,
      started_at: '2026-12-21T12:00:00.000Z',
      local_date: '2026-12-21',
    });
    expect(upsert.mock.calls[0][0]).not.toHaveProperty('calories_kcal');
    expect(outcome).toMatchObject({ ok: true, resumed: false });
    expect(client.getQueryData<GymSession[]>(gymKeys.sessions('u1'))).toHaveLength(1);
  });

  test('resumes an existing open workout without writing', async () => {
    const { wrapper } = setup([open()], []);
    const { result } = await renderHook(() => useWorkout({ now: () => NOW }), { wrapper });
    let outcome: ReturnType<typeof result.current.start> | undefined;
    await act(async () => {
      outcome = result.current.start();
      await flush();
    });
    expect(outcome).toMatchObject({ ok: true, resumed: true, session: { id: 'w1' } });
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe('finish', () => {
  test('sets the end time without touching the calorie columns', async () => {
    const { wrapper, client } = setup([open()], [aSet('w1')]);
    const { result } = await renderHook(() => useWorkout({ now: () => NOW }), { wrapper });
    let outcome: ReturnType<typeof result.current.finish> | undefined;
    await act(async () => {
      outcome = result.current.finish('w1');
      await flush();
    });
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
    expect(upsert.mock.calls[0][0]).toMatchObject({ id: 'w1', user_id: 'u1', ended_at: '2026-12-21T12:00:00.000Z' });
    expect(upsert.mock.calls[0][0]).not.toHaveProperty('calories_kcal');
    expect(upsert.mock.calls[0][0]).not.toHaveProperty('deleted_at');
    expect(outcome).toMatchObject({ ok: true, outcome: 'finished' });
    expect(client.getQueryData<GymSession[]>(gymKeys.sessions('u1'))![0].endedAt).toBe('2026-12-21T12:00:00.000Z');
  });

  test('ends a stale workout two minutes after its last set, not now', async () => {
    const stale = open({ startedAt: '2026-12-21T07:30:00.000Z' });
    const { wrapper, client } = setup([stale], [aSet('w1', '2026-12-21T08:00:00.000Z')]);
    const { result } = await renderHook(() => useWorkout({ now: () => NOW }), { wrapper });
    let outcome: ReturnType<typeof result.current.finish> | undefined;
    await act(async () => {
      outcome = result.current.finish('w1');
      await flush();
    });
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
    expect(upsert.mock.calls[0][0]).toMatchObject({ id: 'w1', ended_at: '2026-12-21T08:02:00.000Z' });
    expect(outcome).toMatchObject({ ok: true, outcome: 'finished', session: { endedAt: '2026-12-21T08:02:00.000Z' } });
    expect(client.getQueryData<GymSession[]>(gymKeys.sessions('u1'))![0].endedAt).toBe('2026-12-21T08:02:00.000Z');
  });

  test('discards a workout with no sets when the history is loaded', async () => {
    const { wrapper, client } = setup([open()], []);
    const { result } = await renderHook(() => useWorkout({ now: () => NOW }), { wrapper });
    let outcome: ReturnType<typeof result.current.finish> | undefined;
    await act(async () => {
      outcome = result.current.finish('w1');
      await flush();
    });
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
    expect(upsert.mock.calls[0][0]).toMatchObject({ id: 'w1', deleted_at: '2026-12-21T12:00:00.000Z' });
    expect(outcome).toEqual({ ok: true, outcome: 'discarded' });
    expect(client.getQueryData<GymSession[]>(gymKeys.sessions('u1'))).toEqual([]);
  });

  test('finishes (never discards) when the history has not loaded', async () => {
    const { wrapper } = setup([open()], undefined);
    const { result } = await renderHook(() => useWorkout({ now: () => NOW }), { wrapper });
    let outcome: ReturnType<typeof result.current.finish> | undefined;
    await act(async () => {
      outcome = result.current.finish('w1');
      await flush();
    });
    expect(outcome).toMatchObject({ ok: true, outcome: 'finished' });
  });

  test('an unknown workout is reported, and an auto session cannot be finished', async () => {
    const auto = open({ id: 'a1', mode: 'auto', endedAt: '2026-12-21T10:00:00.000Z' });
    const { wrapper } = setup([auto], []);
    const { result } = await renderHook(() => useWorkout({ now: () => NOW }), { wrapper });
    expect(result.current.finish('nope')).toEqual({ ok: false, message: 'Workout not found.' });
    expect(result.current.finish('a1')).toEqual({ ok: false, message: 'Workout not found.' });
    await act(async () => flush());
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe('setCalories', () => {
  test('stores a manual value with both columns and updates the cache', async () => {
    const done = open({ endedAt: '2026-12-21T11:00:00.000Z' });
    const { wrapper, client } = setup([done], []);
    const { result } = await renderHook(() => useWorkout({ now: () => NOW }), { wrapper });
    let message: string | null | undefined;
    await act(async () => {
      message = result.current.setCalories('w1', 450);
      await flush();
    });
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
    expect(message).toBeNull();
    expect(upsert.mock.calls[0][0]).toMatchObject({ id: 'w1', calories_kcal: 450, calories_source: 'manual' });
    expect(client.getQueryData<GymSession[]>(gymKeys.sessions('u1'))![0]).toMatchObject({ caloriesKcal: 450, caloriesSource: 'manual' });
  });

  test('null clears both columns', async () => {
    const done = open({ endedAt: '2026-12-21T11:00:00.000Z', caloriesKcal: 450, caloriesSource: 'manual' });
    const { wrapper } = setup([done], []);
    const { result } = await renderHook(() => useWorkout({ now: () => NOW }), { wrapper });
    await act(async () => {
      result.current.setCalories('w1', null);
      await flush();
    });
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
    expect(upsert.mock.calls[0][0]).toMatchObject({ calories_kcal: null, calories_source: null });
  });

  test('an invalid value is rejected without writing', async () => {
    const { wrapper } = setup([open({ endedAt: '2026-12-21T11:00:00.000Z' })], []);
    const { result } = await renderHook(() => useWorkout({ now: () => NOW }), { wrapper });
    expect(result.current.setCalories('w1', 99999)).toBe('Calories must be between 0 and 20000.');
    await act(async () => flush());
    expect(upsert).not.toHaveBeenCalled();
  });
});

describe('closeStale', () => {
  test('closes a stale workout with sets and discards one without, in one cache update', async () => {
    const stale = open({ id: 'a', startedAt: '2026-12-21T07:00:00.000Z' });
    const empty = open({ id: 'b', startedAt: '2026-12-21T06:00:00.000Z' });
    const { wrapper, client } = setup([stale, empty], [aSet('a', '2026-12-21T07:30:00.000Z')]);
    const { result } = await renderHook(() => useWorkout({ now: () => NOW }), { wrapper });
    let count = 0;
    await act(async () => {
      count = result.current.closeStale();
      await flush();
    });
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(2));
    expect(count).toBe(2);
    const rows = upsert.mock.calls.map((c) => c[0]);
    expect(rows.find((r) => r.id === 'a')).toMatchObject({ ended_at: '2026-12-21T07:32:00.000Z' });
    expect(rows.find((r) => r.id === 'b')).toMatchObject({ deleted_at: '2026-12-21T12:00:00.000Z' });
    const cached = client.getQueryData<GymSession[]>(gymKeys.sessions('u1'))!;
    expect(cached.map((s) => s.id)).toEqual(['a']);
    expect(cached[0].endedAt).toBe('2026-12-21T07:32:00.000Z');
  });

  test('does nothing unless both caches are loaded', async () => {
    const stale = open({ startedAt: '2026-12-21T07:00:00.000Z' });
    const { wrapper } = setup([stale], undefined);
    const { result } = await renderHook(() => useWorkout({ now: () => NOW }), { wrapper });
    let count = -1;
    await act(async () => {
      count = result.current.closeStale();
      await flush();
    });
    expect(count).toBe(0);
    expect(upsert).not.toHaveBeenCalled();
  });
});
