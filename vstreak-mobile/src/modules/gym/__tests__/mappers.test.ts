import {
  rowToExercise,
  rowToSession,
  rowToSet,
  sessionToDeleteRow,
  sessionToRow,
  sessionWithCaloriesToRow,
  setToDeleteRow,
  setToRow,
} from '@/modules/gym/mappers';
import type { GymSession, GymSet } from '@/modules/gym/types';

const set: GymSet = {
  id: 's1',
  sessionId: 'sess1',
  exerciseId: 'e1',
  weightKg: 61.235,
  reps: 5,
  isWarmup: false,
  performedAt: '2026-12-22T10:00:00.000Z',
  localDate: '2026-12-22',
  createdAt: '2026-12-22T10:00:00.000Z',
};

test('rowToExercise maps snake_case to camelCase', () => {
  expect(
    rowToExercise({ id: 'e', user_id: null, slug: 'bench', name: 'Bench', equipment: 'free_weight', kind: 'weighted' }),
  ).toEqual({ id: 'e', userId: null, slug: 'bench', name: 'Bench', equipment: 'free_weight', kind: 'weighted', archived: false });
});

test('rowToExercise marks an exercise with deleted_at as archived', () => {
  const base = { id: 'e', user_id: 'u1', slug: null, name: 'Mine', equipment: 'cable' as const, kind: 'weighted' as const };
  expect(rowToExercise({ ...base, deleted_at: '2026-12-23T00:00:00.000Z' }).archived).toBe(true);
  expect(rowToExercise({ ...base, deleted_at: null }).archived).toBe(false);
  expect(rowToExercise(base).archived).toBe(false);
});

test('rowToSet converts numeric strings and keeps a null weight null', () => {
  const row = {
    id: 's1',
    session_id: 'sess1',
    exercise_id: 'e1',
    weight_kg: '61.235',
    reps: 5,
    is_warmup: false,
    performed_at: '2026-12-22T10:00:00.000Z',
    local_date: '2026-12-22',
    created_at: '2026-12-22T10:00:00.000Z',
  };
  expect(rowToSet(row)).toEqual(set);
  expect(rowToSet({ ...row, weight_kg: null }).weightKg).toBeNull();
});

test('setToRow includes every NOT NULL column and the explicit owner, and no deleted_at', () => {
  const row = setToRow(set, 'u1');
  expect(row).toEqual({
    id: 's1',
    user_id: 'u1',
    session_id: 'sess1',
    exercise_id: 'e1',
    weight_kg: 61.235,
    reps: 5,
    is_warmup: false,
    performed_at: '2026-12-22T10:00:00.000Z',
    local_date: '2026-12-22',
    created_at: '2026-12-22T10:00:00.000Z',
  });
  expect('deleted_at' in row).toBe(false);
});

test('setToDeleteRow is the same row plus deleted_at', () => {
  expect(setToDeleteRow(set, 'u1', '2026-12-23T00:00:00.000Z')).toEqual({
    ...setToRow(set, 'u1'),
    deleted_at: '2026-12-23T00:00:00.000Z',
  });
});

const session: GymSession = {
  id: 'sess1',
  localDate: '2026-12-22',
  startedAt: '2026-12-22T10:00:00.000Z',
  endedAt: '2026-12-22T10:30:00.000Z',
  mode: 'auto',
  caloriesKcal: null,
  caloriesSource: null,
};

test('rowToSession maps columns and converts numeric calories', () => {
  expect(
    rowToSession({
      id: 'sess1',
      local_date: '2026-12-22',
      started_at: '2026-12-22T10:00:00.000Z',
      ended_at: '2026-12-22T10:30:00.000Z',
      mode: 'auto',
      calories_kcal: '120.5',
      calories_source: 'estimate',
    }),
  ).toEqual({ ...session, caloriesKcal: 120.5, caloriesSource: 'estimate' });
});

test('sessionToRow leaves the calorie columns out so an update never clobbers them', () => {
  const row = sessionToRow(session, 'u1');
  expect(row).toEqual({
    id: 'sess1',
    user_id: 'u1',
    local_date: '2026-12-22',
    started_at: '2026-12-22T10:00:00.000Z',
    ended_at: '2026-12-22T10:30:00.000Z',
    mode: 'auto',
  });
  expect('calories_kcal' in row).toBe(false);
});

test('sessionToDeleteRow is the session row plus deleted_at', () => {
  expect(sessionToDeleteRow(session, 'u1', '2026-12-23T00:00:00.000Z')).toEqual({
    ...sessionToRow(session, 'u1'),
    deleted_at: '2026-12-23T00:00:00.000Z',
  });
});

test('sessionWithCaloriesToRow adds both calorie columns', () => {
  expect(sessionWithCaloriesToRow({ ...session, caloriesKcal: 450, caloriesSource: 'manual' }, 'u1')).toEqual({
    ...sessionToRow(session, 'u1'),
    calories_kcal: 450,
    calories_source: 'manual',
  });
  expect(sessionWithCaloriesToRow(session, 'u1')).toMatchObject({ calories_kcal: null, calories_source: null });
});
