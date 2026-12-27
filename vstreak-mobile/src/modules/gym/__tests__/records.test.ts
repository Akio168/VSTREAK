import type { PrEvent } from '@/modules/gym/pr';
import { allTimeRecords, weekRecords } from '@/modules/gym/records';
import type { Exercise, GymSet } from '@/modules/gym/types';

const base = { setId: 'a', exerciseId: 'bench', localDate: '2026-12-22', reps: 5, weightKg: 82.5 };
const e1rm: PrEvent = { ...base, kind: 'e1rm', value: 96, previous: 93 };
const repMax: PrEvent = { ...base, kind: 'rep_max', unit: 'kg', value: 82.5, previous: 80 };

test('weekRecords keeps one row per exercise and prefers the estimated 1RM', () => {
  expect(weekRecords([repMax, e1rm])).toEqual([e1rm]);
  const later: PrEvent = { ...repMax, exerciseId: 'row', localDate: '2026-12-24' };
  expect(weekRecords([e1rm, repMax, later])).toEqual([later, e1rm]);
});

test('with only rep records the latest one wins', () => {
  const later: PrEvent = { ...repMax, setId: 'b', localDate: '2026-12-23' };
  expect(weekRecords([later, repMax])).toEqual([later]);
});

const ex = (id: string, kind: Exercise['kind'], archived = false): Exercise => ({ id, userId: null, slug: id, name: id, equipment: 'machine', kind, archived });
const aSet = (exerciseId: string, weightKg: number | null, reps: number, isWarmup = false): GymSet => ({
  id: `${exerciseId}${weightKg}${reps}`, sessionId: 's', exerciseId, weightKg, reps, isWarmup,
  performedAt: '2026-12-22T10:00:00.000Z', localDate: '2026-12-22', createdAt: '2026-12-22T10:00:00.000Z',
});

test('allTimeRecords: best estimated 1RM, best reps without weight, heaviest first', () => {
  const exercises = [ex('bench', 'weighted'), ex('squat', 'weighted'), ex('pull', 'bodyweight'), ex('old', 'weighted', true)];
  const sets = [
    aSet('bench', 80, 5), aSet('bench', 85, 1), aSet('bench', 200, 1, true), aSet('bench', 60, 20),
    aSet('squat', 110, 5), aSet('pull', null, 8), aSet('pull', null, 11), aSet('pull', 20, 5), aSet('old', 300, 1),
  ];
  const rows = allTimeRecords(exercises, sets);
  expect(rows.map((r) => [r.exerciseId, r.weightKg, r.reps])).toEqual([['squat', 110, 5], ['bench', 80, 5], ['pull', 0, 11]]);
  expect(rows[2].e1rm).toBeNull();
});

test('allTimeRecords falls back to the heaviest set when nothing better qualifies', () => {
  const exercises = [ex('raise', 'weighted'), ex('dip', 'bodyweight')];
  const rows = allTimeRecords(exercises, [aSet('raise', 40, 15), aSet('raise', 30, 20), aSet('dip', 10, 8), aSet('dip', 20, 6)]);
  expect(rows.map((r) => [r.exerciseId, r.weightKg, r.reps, r.e1rm])).toEqual([['raise', 40, 15, null], ['dip', 20, 6, null]]);
});
