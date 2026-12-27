import { act, renderHook } from '@testing-library/react-native';
import type { BodyMeasurement } from '@/core/body/types';
import { useMuscleWeek } from '@/modules/gym/hooks/useMuscleWeek';
import { useRecords } from '@/modules/gym/hooks/useRecords';
import { useWeeklyPrs } from '@/modules/gym/hooks/useWeeklyPrs';
import { useTodayCalories, useWeekNumbers, useWeekSummary } from '@/modules/gym/hooks/useWeekSummary';
import { weekRecords } from '@/modules/gym/records';
import type { RegionMap } from '@/modules/gym/regionMap';
import type { Exercise, GymSession, GymSet } from '@/modules/gym/types';

const mockHistory = jest.fn();
const mockSessions = jest.fn();
const mockExercises = jest.fn();
const mockRegions = jest.fn();
const mockMeasurements = jest.fn();
const mockProfile = jest.fn();
jest.mock('@/modules/gym/hooks/useGymHistory', () => ({ useGymHistory: () => ({ data: mockHistory() }) }));
jest.mock('@/modules/gym/hooks/useGymSessions', () => ({ useGymSessions: () => ({ data: mockSessions() }) }));
jest.mock('@/modules/gym/hooks/useExercises', () => ({ useExercises: () => ({ data: mockExercises() }) }));
jest.mock('@/modules/gym/hooks/useRegionMap', () => ({ useRegionMap: () => ({ data: mockRegions() }) }));
jest.mock('@/core/body/useBodyMeasurements', () => ({ useBodyMeasurements: () => ({ data: mockMeasurements() }) }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: mockProfile() }) }));
// useFocusEffect runs its callback while the screen is focused; in tests the screen is always focused.
jest.mock('expo-router', () => {
  const React = require('react');
  return { useFocusEffect: (callback: () => void | (() => void)) => React.useEffect(callback, [callback]) };
});

const bench: Exercise = { id: 'bench', userId: null, slug: 'bench', name: 'Bench press', equipment: 'free_weight', kind: 'weighted' };
const old: Exercise = { ...bench, id: 'old', slug: 'old', name: 'Old machine', archived: true };
const aSet = (id: string, weightKg: number, localDate: string, over: Partial<GymSet> = {}): GymSet => ({
  id,
  sessionId: localDate,
  exerciseId: 'bench',
  weightKg,
  reps: 5,
  isWarmup: false,
  performedAt: `${localDate}T10:00:00.000Z`,
  localDate,
  createdAt: `${localDate}T10:00:00.000Z`,
  ...over,
});
const history = [
  aSet('a', 100, '2026-12-14'),
  aSet('b', 105, '2026-12-22'),
  aSet('c', 40, '2026-12-22', { exerciseId: 'old' }),
];
const sessions: GymSession[] = [
  {
    id: '2026-12-22', localDate: '2026-12-22', startedAt: '2026-12-22T10:00:00.000Z', endedAt: null,
    mode: 'auto', caloriesKcal: null, caloriesSource: null,
  },
];
const regions: RegionMap = { bench: [{ region: 'chest', weight: 1 }] };
const measurements: BodyMeasurement[] = [
  { id: 'm', measuredAt: '2026-12-01T07:00:00.000Z', localDate: '2026-12-01', weightKg: 80 },
];

const wednesday = { now: () => new Date('2026-12-23T12:00:00.000Z') };

beforeEach(() => {
  mockHistory.mockReturnValue(history);
  mockSessions.mockReturnValue(sessions);
  mockExercises.mockReturnValue([bench, old]);
  mockRegions.mockReturnValue(regions);
  mockMeasurements.mockReturnValue(measurements);
  mockProfile.mockReturnValue({ timezone: 'UTC' });
});
afterEach(() => jest.useRealTimers());

const inputs = {
  history: mockHistory,
  sessions: mockSessions,
  exercises: mockExercises,
  regions: mockRegions,
  measurements: mockMeasurements,
  profile: mockProfile,
};

test.each([
  ['useWeekSummary', () => useWeekSummary(wednesday), ['sessions', 'history', 'regions', 'exercises', 'profile']],
  ['useWeekNumbers', () => useWeekNumbers(wednesday), ['sessions', 'history', 'measurements', 'profile']],
  ['useTodayCalories', () => useTodayCalories(wednesday), ['sessions', 'history', 'measurements', 'profile']],
  ['useMuscleWeek', () => useMuscleWeek(wednesday), ['history', 'regions', 'profile']],
  ['useRecords', () => useRecords(wednesday), ['history', 'exercises', 'profile']],
] as const)('%s is null until every input has loaded', async (_name, useHook, needed) => {
  for (const input of needed) {
    const loaded = inputs[input]();
    inputs[input].mockReturnValue(undefined);
    const { result, unmount } = await renderHook(() => useHook());
    expect([input, result.current]).toEqual([input, null]);
    await unmount();
    inputs[input].mockReturnValue(loaded);
  }
  const { result } = await renderHook(() => useHook());
  expect(result.current).not.toBeNull();
});

test('the week follows the profile time zone', async () => {
  // Sunday evening in UTC is already Monday in Tokyo.
  const sundayEvening = { now: () => new Date('2026-12-27T20:00:00.000Z') };
  mockProfile.mockReturnValue({ timezone: 'Asia/Tokyo' });
  const { result } = await renderHook(() => useWeekSummary(sundayEvening));
  expect(result.current?.days[0]).toMatchObject({ localDate: '2026-12-28', isToday: true });
});

test('useWeekSummary describes the days and names exercises, archived ones too', async () => {
  const { result } = await renderHook(() => useWeekSummary(wednesday));
  expect(result.current?.days[1]).toMatchObject({
    localDate: '2026-12-22', workingSets: 2, topGroups: ['chest'], recordExerciseIds: ['bench'],
  });
  expect(result.current?.nameOf('old')).toBe('Old machine');
  expect(result.current?.nameOf('gone')).toBe('Exercise');
});

test('useWeekNumbers gives this week\'s sets and calories', async () => {
  const { result } = await renderHook(() => useWeekNumbers(wednesday));
  expect(result.current).toMatchObject({ workingSets: 2, missing: 'none' });
});

test('useMuscleWeek gives the list and the levels', async () => {
  const { result } = await renderHook(() => useMuscleWeek(wednesday));
  expect(result.current?.list[0]).toEqual({ group: 'chest', sets: 1, level: 1 });
  expect(result.current?.levels.chest).toBe(1);
  expect(result.current?.trained).toBe(true);
});

test.each([
  ['no sets', []],
  ['only warm-ups', [aSet('w', 100, '2026-12-22', { isWarmup: true })]],
  ['only earlier weeks', [aSet('a', 100, '2026-12-14')]],
])('a week with %s is not trained', async (_name, sets) => {
  mockHistory.mockReturnValue(sets);
  const { result } = await renderHook(() => useMuscleWeek(wednesday));
  expect(result.current?.trained).toBe(false);
});

test('an exercise without muscle regions still makes the week trained', async () => {
  mockRegions.mockReturnValue({});
  const { result } = await renderHook(() => useMuscleWeek(wednesday));
  expect(result.current?.trained).toBe(true);
});

test('useRecords matches the weekly PRs, one row per exercise', async () => {
  const { result } = await renderHook(() => ({ records: useRecords(wednesday), weekly: useWeeklyPrs(wednesday) }));
  const { records, weekly } = result.current;
  expect(records?.week).toEqual(weekRecords(weekly.prs));
  expect(records?.week.map((p) => p.setId)).toEqual(['b']);
  expect(records?.allTime.map((r) => [r.exerciseId, r.weightKg])).toEqual([['bench', 105]]);
  expect(records?.nameOf('bench')).toBe('Bench press');
});

test('seriesOf charts only the chosen exercise', async () => {
  const { result } = await renderHook(() => useRecords(wednesday));
  const { kind, points } = result.current!.seriesOf('bench');
  expect(kind).toBe('weighted');
  expect(points.map((p) => p.label)).toEqual(['2026-12-14', '2026-12-22']);
});

test('a dashboard left open past midnight moves to the new week', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-27T23:59:00.000Z'));
  const { result } = await renderHook(() => ({
    summary: useWeekSummary(), numbers: useWeekNumbers(), muscles: useMuscleWeek(), records: useRecords(),
  }));
  expect(result.current.summary?.days[6]).toMatchObject({ localDate: '2026-12-27', isToday: true });
  expect(result.current.numbers?.workingSets).toBe(2);
  expect(result.current.muscles?.trained).toBe(true);
  expect(result.current.records?.week).toHaveLength(1);
  await act(async () => {
    jest.advanceTimersByTime(60_000);
  });
  expect(result.current.summary?.days[0]).toMatchObject({ localDate: '2026-12-28', isToday: true });
  expect(result.current.numbers?.workingSets).toBe(0);
  expect(result.current.muscles?.trained).toBe(false);
  expect(result.current.records?.week).toEqual([]);
});

test('an open workout keeps getting longer', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-22T10:30:00.000Z'));
  mockSessions.mockReturnValue([{ ...sessions[0], mode: 'manual' }]);
  const { result } = await renderHook(() => ({ summary: useWeekSummary(), numbers: useWeekNumbers() }));
  expect(result.current.summary?.days[1].durationMs).toBe(30 * 60_000);
  const kcal = result.current.numbers!.kcal;
  await act(async () => {
    jest.advanceTimersByTime(30 * 60_000);
  });
  expect(result.current.summary?.days[1].durationMs).toBe(60 * 60_000);
  expect(result.current.numbers!.kcal).toBeGreaterThan(kcal);
});

test('useTodayCalories counts the workouts of today in the profile time zone', async () => {
  // Monday evening in UTC is already Tuesday, the day of the workout, in Tokyo.
  const mondayEvening = { now: () => new Date('2026-12-21T20:00:00.000Z') };
  mockProfile.mockReturnValue({ timezone: 'Asia/Tokyo' });
  const tokyo = await renderHook(() => useTodayCalories(mondayEvening));
  expect(tokyo.result.current?.kcal).toBeGreaterThan(0);
  await tokyo.unmount();
  mockProfile.mockReturnValue({ timezone: 'UTC' });
  const utc = await renderHook(() => useTodayCalories(mondayEvening));
  expect(utc.result.current).toEqual({ kcal: 0, missing: 'none' });
});
