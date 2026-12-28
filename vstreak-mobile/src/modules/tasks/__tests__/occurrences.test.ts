import { categoryOf, hasCategory, TASK_CATEGORIES } from '@/modules/tasks/categories';
import { day, task } from '@/modules/tasks/fixtures';
import { isDayFinished, marksFor, occurrencesOn, occursOn } from '@/modules/tasks/occurrences';

const MON = '2026-12-28';
const daily = (id: string, localDate: string, extra = {}) => task(id, { localDate, repeatDays: 127, ...extra });
const dates = (id: string, list: string[], extra = {}) => list.filter((d) => occursOn(daily(id, '2026-12-01', extra), d));

test('a single task occurs on its day only', () => {
  expect(occursOn(task('a'), MON)).toBe(true);
  expect(occursOn(task('a'), '2026-12-29')).toBe(false);
});

test('each weekday has its own bit, Monday first', () => {
  const week = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'];
  week.forEach((date, i) => {
    expect(week.filter((d) => occursOn(task('a', { repeatDays: 1 << i }), d))).toEqual([date]);
  });
});

test('a series runs from its first day to its last, over the end of a year', () => {
  expect(dates('a', ['2026-11-30', '2026-12-01', '2026-12-31', '2027-01-02', '2027-01-03'], { repeatUntil: '2027-01-02' })).toEqual([
    '2026-12-01',
    '2026-12-31',
    '2027-01-02',
  ]);
});

test('29 February is a day like any other', () => {
  expect(occursOn(daily('a', '2028-02-01'), '2028-02-29')).toBe(true);
  // 2028-02-29 is a Tuesday.
  expect(occursOn(daily('a', '2028-02-01', { repeatDays: 2 }), '2028-02-29')).toBe(true);
});

test('a series that ends before it starts never occurs', () => {
  const ended = daily('a', MON, { repeatUntil: '2026-12-27' });
  expect(occursOn(ended, '2026-12-27')).toBe(false);
  expect(occursOn(ended, MON)).toBe(false);
});

test('timed tasks come first by time, then the others by title', () => {
  const tasks = [
    task('b', { title: 'Zed' }),
    task('c', { title: 'Alpha' }),
    task('d', { timeMinutes: 1260 }),
    task('e', { timeMinutes: 0 }),
  ];
  expect(occurrencesOn(MON, tasks, []).map((o) => o.task.id)).toEqual(['e', 'd', 'c', 'b']);
});

test('the stored state comes with the occurrence: none is no state, and a moved one is left out', () => {
  const tasks = [task('a'), task('b'), task('c'), task('d')];
  const days = [day('a', MON, 'done'), day('b', MON, 'none'), day('c', MON, 'moved'), day('d', MON, 'skipped')];
  expect(occurrencesOn(MON, tasks, days).map((o) => [o.task.id, o.localDate, o.status])).toEqual([
    ['a', MON, 'done'],
    ['b', MON, null],
    ['d', MON, 'skipped'],
  ]);
});

test('a day is marked missed first, then planned, then done', () => {
  const tasks = [daily('a', '2026-12-25'), daily('b', '2026-12-25')];
  const days = [
    day('a', '2026-12-25', 'done'),
    day('b', '2026-12-25', 'done'),
    day('a', '2026-12-26', 'done'),
    day('a', '2026-12-27', 'skipped'),
    day('b', '2026-12-27', 'moved'),
    day('a', MON, 'done'),
    day('b', MON, 'none'),
    day('a', '2026-12-29', 'done'),
    day('b', '2026-12-29', 'done'),
  ];
  const all = ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', MON, '2026-12-29', '2026-12-30'];
  expect(marksFor(all, tasks, days, MON)).toEqual({
    '2026-12-24': 'none',
    '2026-12-25': 'done',
    '2026-12-26': 'missed',
    '2026-12-27': 'none',
    [MON]: 'planned',
    '2026-12-29': 'done',
    '2026-12-30': 'planned',
  });
});

test('days older than what is loaded are not marked, because their state is unknown', () => {
  const tasks = [daily('a', '2025-01-01')];
  expect(marksFor(['2025-12-27', '2025-12-28'], tasks, [], MON)).toEqual({ '2025-12-27': 'none', '2025-12-28': 'missed' });
});

test.each([
  ['nothing is due', [], false],
  ['everything is done', [day('a', MON, 'done'), day('b', MON, 'done')], true],
  ['one is left', [day('a', MON, 'done')], false],
  ['one is unticked', [day('a', MON, 'done'), day('b', MON, 'open')], false],
  ['one is skipped', [day('a', MON, 'done'), day('b', MON, 'skipped')], false],
  ['one is moved away', [day('a', MON, 'done'), day('b', MON, 'moved')], true],
] as const)('a day is finished when %s: %#', (name, days, finished) => {
  const tasks = name === 'nothing is due' ? [] : [task('a'), task('b')];
  expect(isDayFinished(MON, tasks, [...days])).toBe(finished);
});

test('an unknown category is shown as General', () => {
  expect(TASK_CATEGORIES.map((c) => c.name)).toEqual(['General', 'Study', 'Coding', 'Fitness', 'Work', 'Personal']);
  expect(categoryOf('study').name).toBe('Study');
  expect(categoryOf('gardening').name).toBe('General');
  expect(hasCategory('work')).toBe(true);
  expect(hasCategory('gardening')).toBe(false);
});
