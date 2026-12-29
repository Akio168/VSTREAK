import { addDays } from '@/core/dates';
import { day, task } from '@/modules/tasks/fixtures';
import { streakOf } from '@/modules/tasks/streak';
import type { Task, TaskDay } from '@/modules/tasks/types';

const TODAY = '2026-12-28';
const daily = task('a', { localDate: '2026-12-01', repeatDays: 127 });
const streak = (wonDays: string[], tasks: Task[] = [daily], days: TaskDay[] = []) => streakOf({ tasks, days, wonDays, today: TODAY });

test('nothing won is no streak', () => {
  expect(streak([])).toBe(0);
});

test('today does not break the streak before it ends, and adds when it is won', () => {
  expect(streak(['2026-12-26', '2026-12-27'])).toBe(2);
  expect(streak(['2026-12-26', '2026-12-27', TODAY])).toBe(3);
});

test('a day with something due that was not won ends it', () => {
  expect(streak(['2026-12-25', '2026-12-27'])).toBe(1);
});

test('a day with nothing due neither adds nor breaks', () => {
  const monday = task('a', { localDate: '2026-12-07', repeatDays: 1 });
  expect(streak(['2026-12-14', '2026-12-21', TODAY], [monday])).toBe(3);
});

test('an unticked day is not won', () => {
  const days = [day('a', '2026-12-26', 'open')];
  expect(streak(['2026-12-25', '2026-12-26', '2026-12-27'], [daily], days)).toBe(1);
});

test("an unticked row of a deleted task does not stop a day counting", () => {
  const days = [day('deleted', '2026-12-27', 'open')];
  expect(streak(['2026-12-27'], [], days)).toBe(1);
});

test('none is as good as no row', () => {
  const days = [day('a', '2026-12-27', 'none')];
  expect(streak(['2026-12-27'], [daily], days)).toBe(1);
  expect(streak(['2026-12-27'], [], days)).toBe(1);
});

test.each(['moved', 'skipped'] as const)('a day that had not ended the streak when its task was %s neither adds nor breaks', (status) => {
  const moved = task('b', { localDate: '2026-12-29' });
  const days = [day('b', '2026-12-26', status)];
  expect(streak(['2026-12-25', '2026-12-27'], [moved], days)).toBe(2);
  expect(streak(['2026-12-25', '2026-12-26', '2026-12-27'], [moved], days)).toBe(2);
});

test('a dropped day with nothing left undone is neutral, also when the task is deleted', () => {
  const won = ['2026-12-25', '2026-12-26', '2026-12-27'];
  expect(streak(won, [daily], [day('a', '2026-12-26', 'done', true)])).toBe(2);
  expect(streak(won, [], [day('deleted', '2026-12-26', 'none', true)])).toBe(2);
  expect(streak(['2026-12-25', '2026-12-27'], [], [day('deleted', '2026-12-26', 'none', true)])).toBe(2);
});

test('a missed day ends it whatever happened to the task afterwards', () => {
  const won = ['2026-12-25', '2026-12-26', '2026-12-27'];
  for (const status of ['moved', 'skipped', 'none', 'done'] as const) {
    expect(streak(won, [daily], [day('a', '2026-12-26', status, true, true)])).toBe(1);
    expect(streak(won, [], [day('deleted', '2026-12-26', status, true, true)])).toBe(1);
  }
});

test('a done task that was deleted still says that its day was not won', () => {
  expect(streak(['2026-12-25', '2026-12-27'], [], [day('deleted', '2026-12-26', 'done')])).toBe(1);
});

test('a won day stays won when a task is added to it later', () => {
  expect(streak(['2026-12-27'], [daily, task('late', { localDate: '2026-12-27' })])).toBe(1);
});

test('it looks back over the 365 days that are loaded', () => {
  const won = Array.from({ length: 400 }, (_, i) => addDays(TODAY, -i));
  expect(streak(won, [])).toBe(366);
});

describe('a day with a dropped task and another one not done', () => {
  const won = ['2026-12-25', '2026-12-27'];
  const b = task('b', { localDate: '2026-12-26' });
  const dropped = day('deleted', '2026-12-26', 'none', true);

  test.each([[[]], [[day('b', '2026-12-26', 'open')]], [[day('b', '2026-12-26', 'none')]]])('ends the streak once it is over (%j)', (rows) => {
    expect(streak(won, [b], [dropped, ...rows])).toBe(1);
  });

  test.each(['done', 'skipped', 'moved'] as const)('stays neutral when the other task is %s', (status) => {
    expect(streak(won, [b], [dropped, day('b', '2026-12-26', status)])).toBe(2);
  });

  test('does not end it while the day is today', () => {
    const today = task('b', { localDate: TODAY });
    expect(streak(['2026-12-26', '2026-12-27'], [today], [day('deleted', TODAY, 'none', true)])).toBe(2);
  });

  test('a task that was moved away, came back and was not done ends it', () => {
    expect(streak(won, [b], [day('b', '2026-12-26', 'none', true)])).toBe(1);
  });
});
