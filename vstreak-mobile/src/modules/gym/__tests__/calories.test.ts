import {
  RESISTANCE_TRAINING_MET,
  estimateKcal,
  sessionCalories,
  sessionDurationMs,
  validateManualCalories,
} from '@/modules/gym/calories';
import type { GymSession, GymSet } from '@/modules/gym/types';

const session = (over: Partial<GymSession> = {}): GymSession => ({
  id: 's1',
  localDate: '2026-12-21',
  startedAt: '2026-12-21T10:00:00.000Z',
  endedAt: '2026-12-21T10:00:00.000Z',
  mode: 'auto',
  caloriesKcal: null,
  caloriesSource: null,
  ...over,
});

const set = (at: string, sessionId = 's1'): GymSet => ({
  id: `set-${at}`,
  sessionId,
  exerciseId: 'e1',
  weightKg: 100,
  reps: 5,
  isWarmup: false,
  performedAt: at,
  localDate: '2026-12-21',
  createdAt: at,
});

const now = new Date('2026-12-21T13:00:00.000Z');

test('the MET constant is the official 3.5 for general resistance training', () => {
  expect(RESISTANCE_TRAINING_MET).toBe(3.5);
});

describe('sessionDurationMs', () => {
  test('auto: first set to last set plus two minutes', () => {
    const sets = [set('2026-12-21T10:00:00.000Z'), set('2026-12-21T10:58:00.000Z')];
    expect(sessionDurationMs(session(), sets, now)).toBe(60 * 60_000);
  });
  test('auto: a single set counts as two minutes', () => {
    expect(sessionDurationMs(session(), [set('2026-12-21T10:00:00.000Z')], now)).toBe(2 * 60_000);
  });
  test('auto: ignores other sessions\' sets and an empty session is zero', () => {
    expect(sessionDurationMs(session(), [set('2026-12-21T10:00:00.000Z', 'other')], now)).toBe(0);
  });
  test('finished manual: end minus start', () => {
    const s = session({ mode: 'manual', endedAt: '2026-12-21T11:30:00.000Z' });
    expect(sessionDurationMs(s, [], now)).toBe(90 * 60_000);
  });
  test('open manual: now minus start', () => {
    const s = session({ mode: 'manual', endedAt: null });
    expect(sessionDurationMs(s, [], now)).toBe(3 * 60 * 60_000);
  });
  test('a manual end before the start never goes negative', () => {
    const s = session({ mode: 'manual', endedAt: '2026-12-21T09:00:00.000Z' });
    expect(sessionDurationMs(s, [], now)).toBe(0);
  });
});

describe('estimateKcal', () => {
  test('3.5 x bodyweight x hours, rounded', () => {
    expect(estimateKcal(60 * 60_000, 80)).toBe(280);
    expect(estimateKcal(2 * 60_000, 80)).toBe(9);
    expect(estimateKcal(90 * 60_000, 82.5)).toBe(433);
  });
  test('unknown bodyweight gives null', () => {
    expect(estimateKcal(60 * 60_000, null)).toBeNull();
  });
});

describe('sessionCalories', () => {
  const sets = [set('2026-12-21T10:00:00.000Z'), set('2026-12-21T10:58:00.000Z')];

  test('derives the estimate from duration and bodyweight', () => {
    expect(sessionCalories(session(), sets, 80, now)).toEqual({ kcal: 280, source: 'estimate', needsBodyweight: false });
  });
  test('without a bodyweight it asks for one', () => {
    expect(sessionCalories(session(), sets, null, now)).toEqual({ kcal: null, source: null, needsBodyweight: true });
  });
  test('a manual value wins over the estimate and needs no bodyweight', () => {
    const s = session({ caloriesKcal: 450, caloriesSource: 'manual' });
    expect(sessionCalories(s, sets, null, now)).toEqual({ kcal: 450, source: 'manual', needsBodyweight: false });
  });
  test('a health value is kept as is', () => {
    const s = session({ caloriesKcal: 500, caloriesSource: 'health' });
    expect(sessionCalories(s, sets, 80, now)).toEqual({ kcal: 500, source: 'health', needsBodyweight: false });
  });
  test('a stored legacy estimate source is ignored and re-derived', () => {
    const s = session({ caloriesKcal: 999, caloriesSource: 'estimate' });
    expect(sessionCalories(s, sets, 80, now)).toEqual({ kcal: 280, source: 'estimate', needsBodyweight: false });
  });
});

test.each([
  [0, null],
  [450, null],
  [20000, null],
  [-1, 'Calories must be between 0 and 20000.'],
  [20001, 'Calories must be between 0 and 20000.'],
  [null, 'Calories must be between 0 and 20000.'],
  [Number.NaN, 'Calories must be between 0 and 20000.'],
])('validateManualCalories(%s)', (input, expected) => {
  expect(validateManualCalories(input)).toBe(expected);
});
