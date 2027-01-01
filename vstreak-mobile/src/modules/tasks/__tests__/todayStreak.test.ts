import { day, task } from '@/modules/tasks/fixtures';
import { bonusText, flameFill, streakLine, todaySummary, weekMarks, winOf } from '@/modules/tasks/todayStreak';
import type { TaskState } from '@/modules/tasks/state';

// Wednesday.
const TODAY = '2026-12-30';
const daily = (id: string) => task(id, { localDate: '2026-12-28', repeatDays: 127 });
const done = (date: string) => ['a', 'b'].map((id) => day(id, date, 'done'));
const state = (over: Partial<TaskState> = {}): TaskState => ({
  tasks: [daily('a'), daily('b')],
  days: [...done('2026-12-28'), ...done('2026-12-29')],
  wonDays: ['2026-12-28', '2026-12-29'],
  ...over,
});
const line = (s: TaskState, streak: number) => streakLine(todaySummary(s, TODAY), streak, s.tasks.length > 0);
const withToday = (...rows: TaskState['days']) => state({ days: [...state().days, ...rows] });

describe('the line under the flame', () => {
  test('says how many are left to add a day', () => {
    expect(line(state(), 2)).toBe('Finish 2 more today to make it 3.');
    expect(line(withToday(day('a', TODAY, 'done')), 2)).toBe('One more today to make it 3.');
  });

  test('says that a won day is done, also when a task was added after it', () => {
    const won = state({ days: [...state().days, ...done(TODAY)], wonDays: ['2026-12-28', '2026-12-29', TODAY] });
    expect(line(won, 3)).toBe('Done for today. See you tomorrow.');
    expect(line({ ...won, tasks: [...won.tasks, daily('c')] }, 3)).toBe('Today already counts. 1 more to do.');
  });

  test('says that yesterday ended a streak, only when there was one to end', () => {
    const broken = state({ days: done('2026-12-28'), wonDays: ['2026-12-28'] });
    expect(line(broken, 0)).toBe('Yesterday ended your streak. Finish today’s 2 tasks to start again.');
    expect(line({ ...broken, days: [...broken.days, day('a', TODAY, 'done')] }, 0)).toBe(
      'Yesterday ended your streak. Finish the other one to start again.',
    );
    expect(line(state({ days: [], wonDays: [] }), 0)).toBe('Finish today’s 2 tasks to start a streak.');
  });

  test('says that the streak holds when nothing is due', () => {
    const s = state({ tasks: [task('a', { localDate: '2027-01-02' })] });
    expect(line(s, 2)).toBe('Nothing due today. Your streak stays at 2.');
    expect(line(s, 0)).toBe('Nothing due today.');
  });

  test.each([
    ['moved', 'moved', 'a'],
    ['skipped', 'skipped', 'a'],
    ['deleted', 'none', 'gone'],
  ] as const)('says that a %s task costs the +50', (verb, status, id) => {
    const row = day(id, TODAY, status, true);
    expect(line(withToday(row), 2)).toBe(`A task was ${verb} today, so no +50. Finish the rest to keep your 2.`);
    expect(line(withToday(row), 0)).toBe(`A task was ${verb} today, so no +50.`);
  });

  test('a dropped task with nothing left holds the streak', () => {
    const s = withToday(day('a', TODAY, 'done'), day('b', TODAY, 'moved'));
    expect(line(s, 2)).toBe('A task was moved today, so no +50. Your streak stays at 2.');
  });

  test('asks for a first task', () => {
    expect(line({ tasks: [], days: [], wonDays: [] }, 0)).toBe('Add your first task to start a streak.');
  });
});

describe('today', () => {
  test('counts the done and the due, without the skipped and the moved', () => {
    expect(todaySummary(withToday(day('a', TODAY, 'done')), TODAY)).toMatchObject({ done: 1, total: 2, won: false });
    expect(todaySummary(withToday(day('a', TODAY, 'skipped')), TODAY)).toMatchObject({ done: 0, total: 1 });
  });

  test('fills the flame by the share done, and lights it only when the day adds to the streak', () => {
    const flame = (s: TaskState) => flameFill(todaySummary(s, TODAY));
    expect(flame(state())).toBe(0);
    expect(flame(withToday(day('a', TODAY, 'done')))).toBe(0.5);
    expect(flame(state({ days: done(TODAY), wonDays: [TODAY] }))).toBe('lit');
    // All that is left is done, but one was moved away: full, and not lit.
    expect(flame(withToday(day('a', TODAY, 'done'), day('b', TODAY, 'moved')))).toBe(1);
    expect(flame(state({ tasks: [] }))).toBe(0);
  });

  test('says what the +50 is doing', () => {
    const text = (s: TaskState) => bonusText(todaySummary(s, TODAY));
    expect(text(state())).toBe('+10 XP a task · +50 XP when all are done');
    expect(text(withToday(day('a', TODAY, 'moved')))).toBe('+10 XP a task · no +50 today');
    expect(text(state({ days: done(TODAY), wonDays: [TODAY] }))).toBe('+50 XP earned today');
    expect(text(withToday(...done(TODAY)))).toBe('+10 XP a task');
  });
});

test('a won day is marked as won, a day done late as done, and a missed one as missed', () => {
  const s = state({ days: [...done('2026-12-28'), ...done('2026-12-29'), day('a', TODAY, 'done')], wonDays: ['2026-12-28'] });
  expect(weekMarks(s, ['2026-12-28', '2026-12-29', TODAY, '2026-12-31'], TODAY)).toEqual({
    '2026-12-28': 'won',
    '2026-12-29': 'done',
    [TODAY]: 'planned',
    '2026-12-31': 'planned',
  });
  expect(weekMarks(state({ days: [], wonDays: [] }), ['2026-12-29'], TODAY)).toEqual({ '2026-12-29': 'missed' });
});

describe('the winning tick', () => {
  const change = {
    tasks: [],
    removed: [],
    days: [day('b', TODAY, 'done')],
    xp: [
      { source: 'task' as const, refId: `b:${TODAY}`, localDate: TODAY },
      { source: 'day' as const, refId: TODAY, localDate: TODAY },
    ],
  };

  test('gives the new streak and the XP of the tick', () => {
    expect(winOf(withToday(day('a', TODAY, 'done')), change, TODAY)).toEqual({ days: 3, gain: 60 });
  });

  test('is nothing without a +50, or on a day that already counts', () => {
    expect(winOf(state(), { ...change, xp: change.xp.slice(0, 1) }, TODAY)).toBeNull();
    const won = state({ days: [...state().days, ...done(TODAY)], wonDays: [TODAY] });
    expect(winOf(won, change, TODAY)).toBeNull();
  });
});
