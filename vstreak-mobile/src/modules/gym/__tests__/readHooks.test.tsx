import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useExercises } from '@/modules/gym/hooks/useExercises';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { useGymSessions } from '@/modules/gym/hooks/useGymSessions';
import { useRegionMap } from '@/modules/gym/hooks/useRegionMap';
import { supabase } from '@/core/supabase/client';

jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/core/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { id: 'u1' } } }),
}));

const from = supabase.from as jest.Mock;

/** A chainable fake of the query builder that resolves to the given pages in order. */
function chain(pages: unknown[][]) {
  const range = jest.fn();
  pages.forEach((data) => range.mockReturnValueOnce(Promise.resolve({ data, error: null })));
  range.mockReturnValue(Promise.resolve({ data: [], error: null }));
  const builder: Record<string, jest.Mock> = {
    select: jest.fn().mockReturnThis(),
    is: jest.fn().mockReturnThis(),
    order: jest.fn().mockReturnThis(),
    range,
  };
  return builder;
}

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => jest.clearAllMocks());

test('useExercises loads every exercise, flags archived ones and does not filter on deleted_at', async () => {
  const builder = chain([
    [
      { id: 'e1', user_id: null, slug: 'bench', name: 'Bench', equipment: 'free_weight', kind: 'weighted', deleted_at: null },
      { id: 'e2', user_id: 'u1', slug: null, name: 'Old', equipment: 'cable', kind: 'weighted', deleted_at: '2026-12-23T00:00:00.000Z' },
    ],
  ]);
  from.mockReturnValue(builder);
  const { result } = await renderHook(() => useExercises(), { wrapper: wrapper() });
  await waitFor(() => expect(result.current.data).toBeDefined());
  expect(from).toHaveBeenCalledWith('exercises');
  expect(builder.is).not.toHaveBeenCalled();
  expect(builder.select).toHaveBeenCalledWith('id,user_id,slug,name,equipment,kind,deleted_at');
  expect(result.current.data).toEqual([
    { id: 'e1', userId: null, slug: 'bench', name: 'Bench', equipment: 'free_weight', kind: 'weighted', archived: false },
    { id: 'e2', userId: 'u1', slug: null, name: 'Old', equipment: 'cable', kind: 'weighted', archived: true },
  ]);
});

test('useGymHistory pages through more than one request and maps numeric weights', async () => {
  const row = (id: string) => ({
    id,
    session_id: 's',
    exercise_id: 'e1',
    weight_kg: '100',
    reps: 5,
    is_warmup: false,
    performed_at: '2026-12-22T10:00:00.000Z',
    local_date: '2026-12-22',
    created_at: '2026-12-22T10:00:00.000Z',
  });
  const firstPage = Array.from({ length: 1000 }, (_, i) => row(`a${i}`));
  const builder = chain([firstPage, [row('last')]]);
  from.mockReturnValue(builder);
  const { result } = await renderHook(() => useGymHistory(), { wrapper: wrapper() });
  await waitFor(() => expect(result.current.data).toBeDefined());
  expect(result.current.data).toHaveLength(1001);
  expect(result.current.data![0].weightKg).toBe(100);
  expect(builder.range.mock.calls).toEqual([[0, 999], [1000, 1999]]);
  expect(from).toHaveBeenCalledWith('gym_sets');
  expect(builder.is).toHaveBeenCalledWith('deleted_at', null);
});

test('useGymSessions loads non-deleted sessions', async () => {
  const builder = chain([[{ id: 's', local_date: '2026-12-22', started_at: '2026-12-22T10:00:00.000Z', ended_at: null, mode: 'manual', calories_kcal: null, calories_source: null }]]);
  from.mockReturnValue(builder);
  const { result } = await renderHook(() => useGymSessions(), { wrapper: wrapper() });
  await waitFor(() => expect(result.current.data).toBeDefined());
  expect(from).toHaveBeenCalledWith('workout_sessions');
  expect(builder.is).toHaveBeenCalledWith('deleted_at', null);
  expect(result.current.data![0]).toMatchObject({ id: 's', mode: 'manual', endedAt: null });
});

test('useRegionMap pages through every non-deleted region in a stable order', async () => {
  const firstPage = Array.from({ length: 1000 }, (_, i) => ({ exercise_id: `e${i}`, region: 'chest', weight: '1.00' }));
  const builder = chain([firstPage, [{ exercise_id: 'e0', region: 'triceps', weight: '0.50' }]]);
  from.mockReturnValue(builder);
  const { result } = await renderHook(() => useRegionMap(), { wrapper: wrapper() });
  await waitFor(() => expect(result.current.data).toBeDefined());
  expect(from).toHaveBeenCalledWith('exercise_regions');
  expect(builder.select).toHaveBeenCalledWith('exercise_id,region,weight');
  expect(builder.is).toHaveBeenCalledWith('deleted_at', null);
  expect(builder.order.mock.calls.slice(0, 2)).toEqual([['exercise_id'], ['region']]);
  expect(builder.range.mock.calls).toEqual([[0, 999], [1000, 1999]]);
  expect(result.current.data!.e0).toEqual([{ region: 'chest', weight: 1 }, { region: 'triceps', weight: 0.5 }]);
});
