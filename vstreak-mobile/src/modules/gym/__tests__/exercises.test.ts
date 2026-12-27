import { equipmentFilters, filterExercises, lastSetFor, recentExerciseIds } from '@/modules/gym/exercises';
import type { Exercise, GymSet } from '@/modules/gym/types';

const ex = (id: string, name: string, equipment: Exercise['equipment'] = 'free_weight'): Exercise => ({
  id,
  userId: null,
  slug: id,
  name,
  equipment,
  kind: 'weighted',
});

const exercises = [ex('1', 'Back squat'), ex('2', 'Leg press', 'machine'), ex('3', 'Bench press'), ex('4', 'Cable row', 'cable')];

test('filterExercises matches words anywhere in the name, case-insensitively, and sorts by name', () => {
  expect(filterExercises(exercises, 'press').map((e) => e.id)).toEqual(['3', '2']);
  expect(filterExercises(exercises, '  SQUAT ').map((e) => e.id)).toEqual(['1']);
});

test('filterExercises also matches the equipment label', () => {
  expect(filterExercises(exercises, 'machine').map((e) => e.id)).toEqual(['2']);
  expect(filterExercises(exercises, 'cable').map((e) => e.id)).toEqual(['4']);
});

test('an empty query returns everything sorted by name', () => {
  expect(filterExercises(exercises, '').map((e) => e.name)).toEqual(['Back squat', 'Bench press', 'Cable row', 'Leg press']);
});

const aSet = (id: string, exerciseId: string, performedAt: string): GymSet => ({
  id,
  sessionId: 's',
  exerciseId,
  weightKg: 50,
  reps: 5,
  isWarmup: false,
  performedAt,
  localDate: performedAt.slice(0, 10),
  createdAt: performedAt,
});

test('recentExerciseIds lists distinct exercises, most recently used first, up to the limit', () => {
  const sets = [
    aSet('a', '1', '2026-12-20T10:00:00Z'),
    aSet('b', '2', '2026-12-21T10:00:00Z'),
    aSet('c', '1', '2026-12-22T10:00:00Z'),
    aSet('d', '3', '2026-12-19T10:00:00Z'),
  ];
  expect(recentExerciseIds(sets, 2)).toEqual(['1', '2']);
  expect(recentExerciseIds(sets, 10)).toEqual(['1', '2', '3']);
});

test('lastSetFor returns the newest set for the exercise, or null', () => {
  const sets = [aSet('a', '1', '2026-12-20T10:00:00Z'), aSet('c', '1', '2026-12-22T10:00:00Z'), aSet('b', '2', '2026-12-23T10:00:00Z')];
  expect(lastSetFor(sets, '1')?.id).toBe('c');
  expect(lastSetFor(sets, '9')).toBeNull();
});

test('recentExerciseIds skips excluded exercises before applying the limit', () => {
  const at = (id: string, exerciseId: string, performedAt: string) => ({ id, exerciseId, performedAt }) as GymSet;
  const sets = [at('a', '1', '2026-12-22T10:00:00Z'), at('b', '2', '2026-12-21T10:00:00Z'), at('c', '3', '2026-12-20T10:00:00Z')];
  expect(recentExerciseIds(sets, 2, new Set(['1']))).toEqual(['2', '3']);
});

test('the equipment filter and the search combine', () => {
  expect(filterExercises(exercises, 'press', 'machine').map((e) => e.id)).toEqual(['2']);
  expect(filterExercises(exercises, '', 'cable').map((e) => e.id)).toEqual(['4']);
  expect(filterExercises(exercises, 'press', 'all')).toEqual(filterExercises(exercises, 'press'));
});

test('equipmentFilters offers the four standard chips, and Other only for a non-archived exercise', () => {
  const standard = [
    { value: 'all', label: 'All' },
    { value: 'free_weight', label: 'Free weights' },
    { value: 'machine', label: 'Machines' },
    { value: 'cable', label: 'Cables' },
    { value: 'bodyweight', label: 'Bodyweight' },
  ];
  expect(equipmentFilters(exercises)).toEqual(standard);
  expect(equipmentFilters([{ ...ex('5', 'Sled', 'other'), archived: true }])).toEqual(standard);
  expect(equipmentFilters([ex('5', 'Sled', 'other')])).toEqual([...standard, { value: 'other', label: 'Other' }]);
});
