import type { BodyMeasurement } from '@/core/body/types';
import type { PrEvent } from '@/modules/gym/pr';
import type { RegionMap } from '@/modules/gym/regionMap';
import type { GymSession, GymSet } from '@/modules/gym/types';
import { dayCalories, weekDays, weekNumbers, type WeekInput } from '@/modules/gym/week';

// Wednesday of the week Monday 21 to Sunday 27 December.
const today = '2026-12-23';
const now = new Date('2026-12-23T12:00:00.000Z');

const at = (localDate: string, time: string) => `${localDate}T${time}:00.000Z`;
const aSet = (id: string, sessionId: string, localDate: string, time = '10:00', over: Partial<GymSet> = {}): GymSet => ({
  id,
  sessionId,
  exerciseId: 'press',
  weightKg: 50,
  reps: 8,
  isWarmup: false,
  performedAt: at(localDate, time),
  localDate,
  createdAt: at(localDate, time),
  ...over,
});
const aSession = (id: string, localDate: string, over: Partial<GymSession> = {}): GymSession => ({
  id,
  localDate,
  startedAt: at(localDate, '10:00'),
  endedAt: null,
  mode: 'auto',
  caloriesKcal: null,
  caloriesSource: null,
  ...over,
});
const regions: RegionMap = {
  press: [{ region: 'chest', weight: 1 }, { region: 'triceps', weight: 0.5 }, { region: 'front_delts', weight: 0.4 }],
  curl: [{ region: 'biceps', weight: 1 }],
};
const pr = (exerciseId: string, localDate: string, setId = 'a'): PrEvent => ({
  kind: 'e1rm', setId, exerciseId, localDate, reps: 5, weightKg: 80, value: 93, previous: 90,
});
const input = (over: Partial<WeekInput> = {}): WeekInput => ({
  sessions: [], sets: [], regions, prs: [], today, now, ...over,
});
const day = (over: Partial<WeekInput>, localDate: string) => weekDays(input(over)).find((d) => d.localDate === localDate)!;

describe('weekDays', () => {
  test('has seven days from Monday, with today and the future flagged', () => {
    const days = weekDays(input());
    expect(days.map((d) => d.localDate)).toEqual([
      '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27',
    ]);
    expect(days.map((d) => d.isToday)).toEqual([false, false, true, false, false, false, false]);
    expect(days.map((d) => d.isFuture)).toEqual([false, false, false, true, true, true, true]);
  });

  test('a day without sets has zeros and empty lists', () => {
    expect(day({ sets: [aSet('a', 's', '2026-12-22')] }, '2026-12-21')).toMatchObject({
      workingSets: 0, durationMs: 0, topGroups: [], recordExerciseIds: [],
    });
  });

  test('a day adds up every session with sets on that date', () => {
    const sessions = [
      aSession('auto', '2026-12-22'),
      aSession('manual', '2026-12-22', { mode: 'manual', startedAt: at('2026-12-22', '15:00'), endedAt: at('2026-12-22', '16:00') }),
      aSession('other', '2026-12-21'),
    ];
    const sets = [
      aSet('a', 'auto', '2026-12-22', '10:00'),
      aSet('b', 'auto', '2026-12-22', '10:10'),
      aSet('c', 'manual', '2026-12-22', '15:30'),
      aSet('d', 'other', '2026-12-21'),
    ];
    // 10 minutes plus the 2 minute padding, and one hour.
    expect(day({ sessions, sets }, '2026-12-22').durationMs).toBe(72 * 60 * 1000);
  });

  test('warm-ups are not counted as working sets', () => {
    const sets = [aSet('a', 's', '2026-12-22'), aSet('b', 's', '2026-12-22', '10:05', { isWarmup: true })];
    expect(day({ sets }, '2026-12-22').workingSets).toBe(1);
  });

  test('the top groups are the two with the most sets that day', () => {
    const sets = [
      aSet('a', 's', '2026-12-22'),
      aSet('b', 's', '2026-12-22', '10:05'),
      aSet('c', 's', '2026-12-21', '10:00', { exerciseId: 'curl' }),
    ];
    expect(day({ sets }, '2026-12-22').topGroups).toEqual(['chest', 'triceps']);
    expect(day({ sets }, '2026-12-21').topGroups).toEqual(['biceps']);
  });

  test('records are listed on their own day, each exercise once', () => {
    const prs = [pr('press', '2026-12-22'), pr('press', '2026-12-22', 'b'), pr('curl', '2026-12-22'), pr('row', '2026-12-21')];
    expect(day({ prs }, '2026-12-22').recordExerciseIds).toEqual(['press', 'curl']);
    expect(day({ prs }, '2026-12-21').recordExerciseIds).toEqual(['row']);
  });
});

describe('weekNumbers', () => {
  const weight = (localDate: string): BodyMeasurement => ({
    id: localDate, measuredAt: at(localDate, '07:00'), localDate, weightKg: 80,
  });
  // One hour, so 3.5 MET x 80 kg = 280 kcal.
  const hour = (id: string, localDate: string, over: Partial<GymSession> = {}) =>
    aSession(id, localDate, { mode: 'manual', endedAt: at(localDate, '11:00'), ...over });
  const numbers = (sessions: GymSession[], sets: GymSet[], measurements: BodyMeasurement[]) =>
    weekNumbers(sessions, sets, measurements, today, now);

  test('counts only this week', () => {
    const sessions = [hour('old', '2026-12-20'), hour('a', '2026-12-21'), hour('next', '2026-12-28')];
    const sets = [aSet('x', 'old', '2026-12-20'), aSet('a', 'a', '2026-12-21'), aSet('w', 'a', '2026-12-21', '10:05', { isWarmup: true })];
    expect(numbers(sessions, sets, [weight('2026-12-01')])).toEqual({ workingSets: 1, kcal: 280, missing: 'none' });
  });

  test('nothing is missing in a week without workouts', () => {
    expect(numbers([], [], [])).toEqual({ workingSets: 0, kcal: 0, missing: 'none' });
  });

  test('all is missing when no workout has a bodyweight', () => {
    expect(numbers([hour('a', '2026-12-21'), hour('b', '2026-12-22')], [], [])).toMatchObject({ kcal: 0, missing: 'all' });
  });

  test('some is missing when only part of the week has a bodyweight', () => {
    const sessions = [hour('a', '2026-12-21'), hour('b', '2026-12-22')];
    expect(numbers(sessions, [], [weight('2026-12-22')])).toMatchObject({ kcal: 280, missing: 'some' });
  });

  test('a manual calorie value counts without a bodyweight', () => {
    const sessions = [hour('a', '2026-12-21', { caloriesKcal: 300, caloriesSource: 'manual' })];
    expect(numbers(sessions, [], [])).toMatchObject({ kcal: 300, missing: 'none' });
  });

  test('an auto session whose sets were all deleted is ignored', () => {
    const sessions = [hour('a', '2026-12-21'), aSession('empty', '2026-12-22')];
    expect(numbers(sessions, [], [weight('2026-12-01')])).toMatchObject({ kcal: 280, missing: 'none' });
    expect(numbers([aSession('empty', '2026-12-22')], [], [])).toMatchObject({ missing: 'none' });
  });
});

describe('dayCalories', () => {
  const weight = (localDate: string): BodyMeasurement => ({
    id: localDate, measuredAt: at(localDate, '07:00'), localDate, weightKg: 80,
  });
  // One hour, so 3.5 MET x 80 kg = 280 kcal.
  const hour = (id: string, localDate: string, over: Partial<GymSession> = {}) =>
    aSession(id, localDate, { mode: 'manual', endedAt: at(localDate, '11:00'), ...over });
  const burned = (sessions: GymSession[], measurements: BodyMeasurement[], sets: GymSet[] = []) =>
    dayCalories(sessions, sets, measurements, today, now);

  test('counts only the workouts of that day', () => {
    const sessions = [hour('before', '2026-12-22'), hour('a', today), hour('after', '2026-12-24')];
    expect(burned(sessions, [weight('2026-12-01')])).toEqual({ kcal: 280, missing: 'none' });
  });

  test('a day without workouts is a known zero', () => {
    expect(burned([hour('before', '2026-12-22')], [])).toEqual({ kcal: 0, missing: 'none' });
  });

  test('says when no workout can be estimated', () => {
    expect(burned([hour('a', today), hour('b', today)], [])).toEqual({ kcal: 0, missing: 'all' });
  });

  test('says when only some workouts can be estimated', () => {
    const typed = hour('b', today, { caloriesKcal: 300, caloriesSource: 'manual' });
    expect(burned([hour('a', today), typed], [])).toEqual({ kcal: 300, missing: 'some' });
  });

  test('an entered value counts without a bodyweight', () => {
    expect(burned([hour('a', today, { caloriesKcal: 300, caloriesSource: 'manual' })], [])).toEqual({ kcal: 300, missing: 'none' });
  });

  test('an empty leftover session does not count', () => {
    expect(burned([aSession('empty', today)], [])).toEqual({ kcal: 0, missing: 'none' });
  });
});
