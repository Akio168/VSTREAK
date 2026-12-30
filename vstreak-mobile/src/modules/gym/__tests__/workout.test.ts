import { activeWorkout, finishedWorkoutOn, staleWorkouts, workoutStats } from '@/modules/gym/workout';
import type { PrEvent, SetAnalysis } from '@/modules/gym/pr';
import type { GymSession, GymSet } from '@/modules/gym/types';

const session = (id: string, over: Partial<GymSession> = {}): GymSession => ({
  id,
  localDate: '2026-12-21',
  startedAt: '2026-12-21T10:00:00.000Z',
  endedAt: null,
  mode: 'manual',
  caloriesKcal: null,
  caloriesSource: null,
  ...over,
});

const set = (id: string, sessionId: string, over: Partial<GymSet> = {}): GymSet => ({
  id,
  sessionId,
  exerciseId: 'e1',
  weightKg: 100,
  reps: 5,
  isWarmup: false,
  performedAt: '2026-12-21T10:10:00.000Z',
  localDate: '2026-12-21',
  createdAt: '2026-12-21T10:10:00.000Z',
  ...over,
});

describe('activeWorkout', () => {
  test('none when there are no open manual sessions', () => {
    expect(activeWorkout([])).toBeNull();
    expect(activeWorkout([session('a', { endedAt: '2026-12-21T11:00:00.000Z' }), session('b', { mode: 'auto', endedAt: '2026-12-21T10:00:00.000Z' })])).toBeNull();
  });
  test('the open manual session with the latest start', () => {
    const older = session('old', { startedAt: '2026-12-20T10:00:00.000Z' });
    const newer = session('new', { startedAt: '2026-12-21T10:00:00.000Z' });
    expect(activeWorkout([older, newer])?.id).toBe('new');
  });
});

describe('workoutStats', () => {
  const now = new Date('2026-12-21T12:00:00.000Z');
  const finished = session('w', { endedAt: '2026-12-21T11:00:00.000Z' });
  const prEvent: PrEvent = {
    kind: 'e1rm', setId: 's2', exerciseId: 'e1', localDate: '2026-12-21', reps: 5, weightKg: 105, value: 122.5, previous: 116.67,
  };
  const analyses = new Map<string, SetAnalysis>([
    ['s1', { setId: 's1', first: true, prs: [] }],
    ['s2', { setId: 's2', first: false, prs: [prEvent] }],
    ['x1', { setId: 'x1', first: false, prs: [{ ...prEvent, setId: 'x1' }] }],
  ]);
  const sets = [
    set('s1', 'w', { weightKg: 100, reps: 5 }),
    set('s2', 'w', { weightKg: 105, reps: 5, exerciseId: 'e2' }),
    set('wu', 'w', { weightKg: 60, reps: 8, isWarmup: true }),
    set('bw', 'w', { weightKg: null, reps: 10, exerciseId: 'e3' }),
    set('x1', 'other', { weightKg: 200, reps: 5 }),
  ];

  test('duration, volume of working weighted sets, set counts, exercises and PRs of that session only', () => {
    const stats = workoutStats(finished, sets, analyses, now);
    expect(stats.durationMs).toBe(60 * 60_000);
    expect(stats.volumeKg).toBe(100 * 5 + 105 * 5);
    expect(stats.workingSets).toBe(3);
    expect(stats.warmupSets).toBe(1);
    expect(stats.exerciseCount).toBe(3);
    expect(stats.prs).toEqual([prEvent]);
  });
  test('an open workout runs until now', () => {
    expect(workoutStats(session('w'), sets, analyses, now).durationMs).toBe(2 * 60 * 60_000);
  });
});

describe('staleWorkouts', () => {
  const now = new Date('2026-12-21T14:00:00.000Z');

  test('nothing to do when the last activity is under three hours old', () => {
    const s = session('a');
    const sets = [set('s1', 'a', { performedAt: '2026-12-21T11:00:01.000Z' })];
    expect(staleWorkouts([s], sets, now)).toEqual({ close: [], discard: [] });
  });
  test('closes at the last set plus two minutes at exactly three hours', () => {
    const s = session('a');
    const sets = [set('s1', 'a', { performedAt: '2026-12-21T11:00:00.000Z' })];
    const result = staleWorkouts([s], sets, now);
    expect(result.discard).toEqual([]);
    expect(result.close).toEqual([{ session: s, endedAt: '2026-12-21T11:02:00.000Z' }]);
  });
  test('discards a stale workout with no sets', () => {
    const s = session('a', { startedAt: '2026-12-21T09:00:00.000Z' });
    expect(staleWorkouts([s], [], now)).toEqual({ close: [], discard: [s] });
  });
  test('a workout with no sets that started under three hours ago is left alone', () => {
    const s = session('a', { startedAt: '2026-12-21T12:00:00.000Z' });
    expect(staleWorkouts([s], [], now)).toEqual({ close: [], discard: [] });
  });
  test('finished and auto sessions are never touched', () => {
    const done = session('done', { endedAt: '2026-12-21T09:30:00.000Z' });
    const auto = session('auto', { mode: 'auto', endedAt: '2026-12-21T09:00:00.000Z' });
    expect(staleWorkouts([done, auto], [], now)).toEqual({ close: [], discard: [] });
  });
  test('the end is never before the start', () => {
    const s = session('a', { startedAt: '2026-12-21T09:00:00.000Z' });
    const sets = [set('s1', 'a', { performedAt: '2026-12-21T08:00:00.000Z' })];
    const result = staleWorkouts([s], sets, now);
    expect(Date.parse(result.close[0].endedAt)).toBeGreaterThanOrEqual(Date.parse(s.startedAt));
  });
});

describe('finishedWorkoutOn', () => {
  const ended = session('s', { endedAt: '2026-12-21T11:00:00.000Z' });
  const sets = [set('x', 's')];
  const on = (sessions: GymSession[], date = '2026-12-21', zone = 'UTC') => finishedWorkoutOn(sessions, sets, date, zone);

  test('a workout started by hand, ended and with a set', () => {
    expect(on([ended])).toBe(true);
  });

  test.each<[string, GymSession]>([
    ['still open', session('s')],
    ['logged without starting a workout', { ...ended, mode: 'auto' }],
    ['without sets', { ...ended, id: 'empty' }],
  ])('not one that is %s', (_name, s) => {
    expect(on([s])).toBe(false);
  });

  test.each<[string, string]>([
    ['with sets after its start', '2026-12-21T10:00:00.000Z'],
    ['that starts after its last set', '2026-12-21T10:30:00.000Z'],
  ])('not a forgotten one that was closed by the app, %s', (_name, startedAt) => {
    const [{ session: s, endedAt }] = staleWorkouts([session('s', { startedAt })], sets, new Date('2026-12-21T15:00:00.000Z')).close;
    expect(on([{ ...s, endedAt }])).toBe(false);
    // As the database writes it.
    expect(on([{ ...s, endedAt: endedAt.replace('.000Z', '+00:00') }])).toBe(false);
    expect(on([{ ...s, endedAt }, { ...ended, startedAt }])).toBe(true);
  });

  test('counts on the day it ended, in the time zone given', () => {
    const overnight = session('s', { localDate: '2026-12-21', endedAt: '2026-12-21T16:30:00.000Z' });
    expect(on([overnight], '2026-12-22', 'Asia/Singapore')).toBe(true);
    expect(on([overnight], '2026-12-21', 'Asia/Singapore')).toBe(false);
  });
});
