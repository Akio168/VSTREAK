import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { registerWriteDefaults } from '@/core/offline/writes';
import { gymKeys } from '@/modules/gym/keys';
import { useCustomExercise } from '@/modules/gym/hooks/useCustomExercise';
import { supabase } from '@/core/supabase/client';
import type { Exercise } from '@/modules/gym/types';

jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));

const upsert = jest.fn();
const from = supabase.from as jest.Mock;
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
const NOW = new Date('2026-12-23T09:00:00.000Z');

beforeEach(() => {
  jest.clearAllMocks();
  upsert.mockResolvedValue({ error: null, status: 201 });
  from.mockReturnValue({ upsert });
  onlineManager.setOnline(true);
});

const builtIn: Exercise = { id: 'bench', userId: null, slug: 'bench', name: 'Bench press', equipment: 'free_weight', kind: 'weighted' };
const mine: Exercise = { id: 'mine', userId: 'u1', slug: null, name: 'Cable pullover', equipment: 'cable', kind: 'weighted', archived: false };

function setup(exercises?: Exercise[], regions?: { region: string; weight: number }[]) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false, gcTime: Infinity }, queries: { gcTime: Infinity } } });
  registerWriteDefaults(client);
  if (exercises) client.setQueryData(gymKeys.exercises('u1'), exercises);
  if (regions) client.setQueryData(gymKeys.regions('u1', 'mine'), regions);
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

describe('create', () => {
  test('writes the exercise first, then each region with the composite conflict key, and updates the caches', async () => {
    const { wrapper, client } = setup([builtIn]);
    const { result } = await renderHook(() => useCustomExercise({ now: () => NOW }), { wrapper });
    let outcome: ReturnType<typeof result.current.create> | undefined;
    await act(async () => {
      outcome = result.current.create({
        name: ' Cable pullover ',
        equipment: 'cable',
        kind: 'weighted',
        selection: { lats: 'main', triceps: 'light' },
      });
      await flush();
    });
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(3));
    expect(from.mock.calls.map((c) => c[0])).toEqual(['exercises', 'exercise_regions', 'exercise_regions']);
    expect(upsert.mock.calls[0][0]).toMatchObject({ user_id: 'u1', name: 'Cable pullover', equipment: 'cable', kind: 'weighted' });
    expect(upsert.mock.calls[0][0]).not.toHaveProperty('slug');
    expect(upsert.mock.calls[0][1]).toEqual({ onConflict: 'id' });
    expect(upsert.mock.calls[1][0]).toMatchObject({ exercise_id: upsert.mock.calls[0][0].id, region: 'lats', weight: 1, deleted_at: null });
    expect(upsert.mock.calls[1][1]).toEqual({ onConflict: 'exercise_id,region' });
    expect(upsert.mock.calls[2][0]).toMatchObject({ region: 'triceps', weight: 0.3 });
    expect(outcome).toMatchObject({ ok: true });
    const cached = client.getQueryData<Exercise[]>(gymKeys.exercises('u1'))!;
    expect(cached).toHaveLength(2);
    expect(cached[1]).toMatchObject({ name: 'Cable pullover', userId: 'u1', slug: null, archived: false });
  });

  test('rejects an invalid form and a duplicate name without writing', async () => {
    const { wrapper } = setup([builtIn]);
    const { result } = await renderHook(() => useCustomExercise({ now: () => NOW }), { wrapper });
    expect(result.current.create({ name: 'Bench press', equipment: 'cable', kind: 'weighted', selection: { lats: 'main' } })).toEqual({
      ok: false,
      message: 'An exercise with this name already exists.',
    });
    expect(result.current.create({ name: 'New', equipment: 'cable', kind: 'weighted', selection: {} })).toEqual({
      ok: false,
      message: 'Choose one main muscle region.',
    });
    await act(async () => flush());
    expect(upsert).not.toHaveBeenCalled();
  });

  test('does not create a partial exercises cache when it has not loaded', async () => {
    const { wrapper, client } = setup(undefined);
    const { result } = await renderHook(() => useCustomExercise({ now: () => NOW }), { wrapper });
    await act(async () => {
      result.current.create({ name: 'New', equipment: 'cable', kind: 'weighted', selection: { lats: 'main' } });
      await flush();
    });
    expect(upsert).toHaveBeenCalledTimes(2);
    expect(client.getQueryData(gymKeys.exercises('u1'))).toBeUndefined();
  });
});

describe('update', () => {
  test('upserts the exercise, keeps its kind, soft-deletes removed regions and re-enables kept ones', async () => {
    const { wrapper, client } = setup([builtIn, mine], [
      { region: 'lats', weight: 1 },
      { region: 'chest', weight: 0.3 },
    ]);
    const { result } = await renderHook(() => useCustomExercise({ now: () => NOW }), { wrapper });
    let outcome: ReturnType<typeof result.current.update> | undefined;
    await act(async () => {
      outcome = result.current.update('mine', { name: 'Cable pullover v2', equipment: 'machine', selection: { lats: 'main', biceps: 'strong' } });
      await flush();
    });
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(4));
    expect(outcome).toEqual({ ok: true });
    expect(upsert.mock.calls[0][0]).toMatchObject({ id: 'mine', user_id: 'u1', name: 'Cable pullover v2', equipment: 'machine', kind: 'weighted' });
    const regionWrites = upsert.mock.calls.slice(1).map((c) => c[0]);
    expect(regionWrites).toContainEqual({ exercise_id: 'mine', region: 'lats', weight: 1, deleted_at: null });
    expect(regionWrites).toContainEqual({ exercise_id: 'mine', region: 'biceps', weight: 0.7, deleted_at: null });
    expect(regionWrites).toContainEqual({ exercise_id: 'mine', region: 'chest', weight: 0.3, deleted_at: '2026-12-23T09:00:00.000Z' });
    expect(client.getQueryData<Exercise[]>(gymKeys.exercises('u1'))![1].name).toBe('Cable pullover v2');
  });

  test('is refused without any write while the regions cache is not loaded', async () => {
    const { wrapper } = setup([builtIn, mine]);
    const { result } = await renderHook(() => useCustomExercise({ now: () => NOW }), { wrapper });
    expect(result.current.update('mine', { name: 'Cable pullover', equipment: 'cable', selection: { biceps: 'main' } })).toEqual({
      ok: false,
      message: 'Muscle regions are still loading.',
    });
    await act(async () => flush());
    expect(upsert).not.toHaveBeenCalled();
  });

  test('never changes the kind: the stored kind is written back', async () => {
    const bw: Exercise = { ...mine, kind: 'bodyweight' };
    const { wrapper } = setup([builtIn, bw], [{ region: 'lats', weight: 1 }]);
    const { result } = await renderHook(() => useCustomExercise({ now: () => NOW }), { wrapper });
    await act(async () => {
      result.current.update('mine', { name: 'Cable pullover', equipment: 'machine', selection: { lats: 'main' } });
      await flush();
    });
    await waitFor(() => expect(upsert).toHaveBeenCalled());
    expect(upsert.mock.calls[0][0]).toMatchObject({ id: 'mine', kind: 'bodyweight' });
  });

  test('update and archive do not create an exercises cache when it is not loaded', async () => {
    const { wrapper, client } = setup(undefined, [{ region: 'lats', weight: 1 }]);
    const { result } = await renderHook(() => useCustomExercise({ now: () => NOW }), { wrapper });
    let outcome: unknown;
    await act(async () => {
      outcome = result.current.update('mine', { name: 'X', equipment: 'cable', selection: { lats: 'main' } });
      result.current.archive('mine');
      await flush();
    });
    expect(outcome).toEqual({ ok: false, message: 'Exercise not found.' });
    expect(upsert).not.toHaveBeenCalled();
    expect(client.getQueryData(gymKeys.exercises('u1'))).toBeUndefined();
  });

  test('keeping its own name is not a duplicate; built-ins and unknown ids are refused', async () => {
    const { wrapper } = setup([builtIn, mine], []);
    const { result } = await renderHook(() => useCustomExercise({ now: () => NOW }), { wrapper });
    const args = { equipment: 'cable', selection: { lats: 'main' } } as const;
    const outcomes: unknown[] = [];
    await act(async () => {
      outcomes.push(result.current.update('mine', { name: 'Cable pullover', ...args }));
      outcomes.push(result.current.update('bench', { name: 'X', ...args }));
      outcomes.push(result.current.update('nope', { name: 'X', ...args }));
      await flush();
    });
    expect(outcomes).toEqual([{ ok: true }, { ok: false, message: 'Exercise not found.' }, { ok: false, message: 'Exercise not found.' }]);
  });
});

describe('archive', () => {
  test('soft-deletes the exercise and flags it archived in the cache', async () => {
    const { wrapper, client } = setup([builtIn, mine]);
    const { result } = await renderHook(() => useCustomExercise({ now: () => NOW }), { wrapper });
    await act(async () => {
      result.current.archive('mine');
      await flush();
    });
    await waitFor(() => expect(upsert).toHaveBeenCalledTimes(1));
    expect(upsert.mock.calls[0][0]).toMatchObject({ id: 'mine', user_id: 'u1', deleted_at: '2026-12-23T09:00:00.000Z' });
    expect(client.getQueryData<Exercise[]>(gymKeys.exercises('u1'))![1].archived).toBe(true);
  });
});

describe('region map', () => {
  const loaded = { bench: [{ region: 'chest', weight: 1 }] };
  const key = gymKeys.regionMap('u1');

  test('create adds the new exercise to a loaded map', async () => {
    const { wrapper, client } = setup([builtIn]);
    client.setQueryData(key, loaded);
    const { result } = await renderHook(() => useCustomExercise({ now: () => NOW }), { wrapper });
    let outcome: ReturnType<typeof result.current.create> | undefined;
    await act(async () => {
      outcome = result.current.create({ name: 'New', equipment: 'cable', kind: 'weighted', selection: { triceps: 'light', lats: 'main' } });
      await flush();
    });
    const id = (outcome as { id: string }).id;
    expect(client.getQueryData(key)).toEqual({
      ...loaded,
      [id]: [{ region: 'lats', weight: 1 }, { region: 'triceps', weight: 0.3 }],
    });
  });

  test('update replaces the exercise in a loaded map', async () => {
    const { wrapper, client } = setup([builtIn, mine], [{ region: 'lats', weight: 1 }]);
    client.setQueryData(key, { ...loaded, mine: [{ region: 'lats', weight: 1 }] });
    const { result } = await renderHook(() => useCustomExercise({ now: () => NOW }), { wrapper });
    await act(async () => {
      result.current.update('mine', { name: 'Cable pullover', equipment: 'cable', selection: { biceps: 'main' } });
      await flush();
    });
    expect(client.getQueryData(key)).toEqual({ ...loaded, mine: [{ region: 'biceps', weight: 1 }] });
  });

  test('neither create nor update makes a map that was not loaded', async () => {
    const { wrapper, client } = setup([builtIn, mine], [{ region: 'lats', weight: 1 }]);
    const { result } = await renderHook(() => useCustomExercise({ now: () => NOW }), { wrapper });
    let outcomes: unknown[] = [];
    await act(async () => {
      outcomes = [
        result.current.create({ name: 'New', equipment: 'cable', kind: 'weighted', selection: { lats: 'main' } }),
        result.current.update('mine', { name: 'Cable pullover', equipment: 'cable', selection: { biceps: 'main' } }),
      ];
      await flush();
    });
    expect(outcomes).toMatchObject([{ ok: true }, { ok: true }]);
    expect(client.getQueryData(key)).toBeUndefined();
  });
});
