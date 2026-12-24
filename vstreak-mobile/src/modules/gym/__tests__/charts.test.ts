import { addDays } from '@/core/dates';
import { exerciseSeries, weeklyCalories, weeklyVolume } from '@/modules/gym/charts';
import type { GymSession, GymSet } from '@/modules/gym/types';

let n = 0;
const aSet = (localDate: string, weightKg: number | null, reps: number, extra: Partial<GymSet> = {}): GymSet => ({
  id: `set${(n += 1)}`,
  sessionId: 's',
  exerciseId: 'e',
  weightKg,
  reps,
  isWarmup: false,
  performedAt: `${localDate}T10:00:00.000Z`,
  localDate,
  createdAt: `${localDate}T10:00:00.000Z`,
  ...extra,
});

const session = (id: string, localDate: string, extra: Partial<GymSession> = {}): GymSession => ({
  id,
  localDate,
  startedAt: `${localDate}T10:00:00.000Z`,
  endedAt: `${localDate}T11:00:00.000Z`,
  mode: 'manual',
  caloriesKcal: null,
  caloriesSource: null,
  ...extra,
});

// 2026-12-24 is a Thursday; its week starts on Monday 2026-12-21.
const TODAY = '2026-12-24';
const NOW = new Date('2026-12-24T12:00:00.000Z');

test('weighted series takes the best estimated 1RM of each day', () => {
  const series = exerciseSeries('weighted', [
    aSet('2026-12-02', 120, 1),
    aSet('2026-12-01', 100, 6),
    aSet('2026-12-01', 90, 1),
    aSet('2026-12-01', 200, 1, { isWarmup: true }),
    aSet('2026-12-01', 80, 20),
    aSet('2026-12-03', 50, 15),
  ]);
  expect(series.map((p) => [p.label, p.value])).toEqual([
    ['2026-12-01', 120],
    ['2026-12-02', 120],
  ]);
  expect(series[1].x - series[0].x).toBe(24 * 60 * 60 * 1000);
});

test('bodyweight series takes the best unweighted reps', () => {
  const series = exerciseSeries('bodyweight', [
    aSet('2026-12-01', null, 8),
    aSet('2026-12-01', 0, 11),
    aSet('2026-12-01', 10, 20),
    aSet('2026-12-02', null, 30, { isWarmup: true }),
  ]);
  expect(series.map((p) => p.value)).toEqual([11]);
});

test('the series keeps the last 24 days that have data', () => {
  const sets = Array.from({ length: 30 }, (_, i) => aSet(addDays('2026-11-01', i), 100, 1));
  const series = exerciseSeries('weighted', sets);
  expect(series).toHaveLength(24);
  expect(series[0].label).toBe('2026-11-07');
});

test('weekly volume covers 12 Monday weeks with zeros', () => {
  const points = weeklyVolume(
    [
      aSet('2026-12-21', 100, 5),
      aSet('2026-12-27', 100, 1),
      aSet('2026-12-20', 50, 2),
      aSet('2026-12-22', 500, 5, { isWarmup: true }),
      aSet('2026-10-04', 100, 5),
    ],
    TODAY,
  );
  expect(points).toHaveLength(12);
  expect(points[0].label).toBe('2026-10-05');
  expect(points[11]).toMatchObject({ label: '2026-12-21', value: 600 });
  expect(points[10].value).toBe(100);
  expect(points[0].value).toBe(0);
});

test('weekly calories sums derived and manual values and flags missing bodyweight', () => {
  const sessions = [
    session('a', '2026-12-21'),
    session('b', '2026-12-22', { caloriesKcal: 100, caloriesSource: 'manual' }),
    session('c', '2026-12-01'),
  ];
  const measurements = [{ id: 'm', measuredAt: '2026-12-10T08:00:00.000Z', localDate: '2026-12-10', weightKg: 80 }];
  const result = weeklyCalories(sessions, [], measurements, TODAY, NOW);
  expect(result.points[11].value).toBe(280 + 100);
  expect(result.missingBodyweight).toBe(true);
  expect(weeklyCalories([sessions[0]], [], measurements, TODAY, NOW).missingBodyweight).toBe(false);
});

test('weekly calories ignores an auto session with no sets', () => {
  const result = weeklyCalories([session('a', '2026-12-21', { mode: 'auto', endedAt: null })], [], [], TODAY, NOW);
  expect(result.missingBodyweight).toBe(false);
  expect(result.points[11].value).toBe(0);
});
