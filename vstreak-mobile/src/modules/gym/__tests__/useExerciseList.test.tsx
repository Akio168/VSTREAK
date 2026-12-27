import { act, renderHook } from '@testing-library/react-native';
import { useExerciseList } from '@/modules/gym/hooks/useExerciseList';
import type { Exercise } from '@/modules/gym/types';

let mockExercises: Exercise[] | undefined;
let mockRegions: Record<string, unknown> | undefined;
jest.mock('@/modules/gym/hooks/useExercises', () => ({ useExercises: () => ({ data: mockExercises }) }));
jest.mock('@/modules/gym/hooks/useRegionMap', () => ({ useRegionMap: () => ({ data: mockRegions }) }));

const ex = (id: string, name: string, equipment: Exercise['equipment'], archived = false): Exercise => ({
  id,
  userId: null,
  slug: id,
  name,
  equipment,
  kind: 'weighted',
  archived,
});

const all = [
  ex('1', 'Leg press', 'machine'),
  ex('2', 'Bench press', 'free_weight'),
  ex('3', 'Sled push', 'other'),
  ex('4', 'Old press', 'machine', true),
];

beforeEach(() => {
  mockExercises = all;
  mockRegions = undefined;
});

const ids = (list: Exercise[]) => list.map((e) => e.id);

test('is loading until the exercises arrive, without waiting for the regions', async () => {
  mockExercises = undefined;
  const { result, rerender } = await renderHook(() => useExerciseList());
  expect(result.current.loading).toBe(true);
  expect(result.current.visible).toEqual([]);

  mockExercises = all;
  await rerender(undefined);
  expect(result.current.loading).toBe(false);
  expect(result.current.regions).toBeUndefined();
});

test('leaves out archived exercises, sorts by name and passes the regions through', async () => {
  mockRegions = { '1': [{ region: 'quads', weight: 1 }] };
  const { result } = await renderHook(() => useExerciseList());
  expect(ids(result.current.visible)).toEqual(['2', '1', '3']);
  expect(result.current.regions).toBe(mockRegions);
});

test('search and filter combine', async () => {
  const { result } = await renderHook(() => useExerciseList());
  await act(async () => {
    result.current.setQuery('press');
    result.current.setFilter('machine');
  });
  expect(result.current.query).toBe('press');
  expect(result.current.filter).toBe('machine');
  expect(ids(result.current.visible)).toEqual(['1']);
});

test('falls back to all when the chosen filter disappears', async () => {
  const { result, rerender } = await renderHook(() => useExerciseList());
  await act(async () => result.current.setFilter('other'));
  expect(ids(result.current.visible)).toEqual(['3']);

  mockExercises = all.map((e) => (e.id === '3' ? { ...e, archived: true } : e));
  await rerender(undefined);
  expect(result.current.filter).toBe('all');
  expect(result.current.filters.map((f) => f.value)).not.toContain('other');
  expect(ids(result.current.visible)).toEqual(['2', '1']);
});
