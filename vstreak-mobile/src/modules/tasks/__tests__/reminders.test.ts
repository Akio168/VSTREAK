import { day, task } from '@/modules/tasks/fixtures';
import { wantedReminders } from '@/modules/tasks/reminders';
import type { TaskState } from '@/modules/tasks/state';
import type { Task, TaskDay } from '@/modules/tasks/types';

// Wednesday.
const now = new Date('2026-12-30T12:00:00Z');
const state = (tasks: Task[], days: TaskDay[] = []): TaskState => ({ tasks, days, wonDays: [] });
const options = { now, timeZone: 'UTC', missedNotice: false };
const wanted = (tasks: Task[], days?: TaskDay[], over = {}) => wantedReminders(state(tasks, days), { ...options, ...over });
const evening = (extra: Partial<Task> = {}) =>
  task('read', { title: 'Read', localDate: '2026-12-30', timeMinutes: 21 * 60, remindBefore: 10, ...extra });
const times = (list: { at: Date }[]) => list.map((r) => r.at.toISOString().slice(0, 16));

test('a reminder names the task and its time, and opens its day', () => {
  expect(wanted([evening()])).toEqual([
    { id: 'task:read:2026-12-30', at: new Date('2026-12-30T20:50:00Z'), title: 'Read', body: '9:00 pm', path: '/tasks?day=2026-12-30' },
  ]);
});

test('one that comes the day before says so', () => {
  const [first] = wanted([evening({ localDate: '2026-12-31', remindBefore: 1440 })]);
  expect(first).toMatchObject({ at: new Date('2026-12-30T21:00:00Z'), body: 'Tomorrow, 9:00 pm', path: '/tasks?day=2026-12-31' });
  expect(wanted([evening({ localDate: '2026-12-31', timeMinutes: 5 })])[0]).toMatchObject({ body: 'Tomorrow, 12:05 am' });
});

test('nothing without a time or a reminder', () => {
  expect(wanted([evening({ timeMinutes: null, remindBefore: null }), evening({ remindBefore: null })])).toEqual([]);
});

test.each(['done', 'moved', 'skipped'] as const)('nothing for one that is %s, but for one that was unticked', (status) => {
  expect(wanted([evening()], [day('read', '2026-12-30', status)])).toEqual([]);
  expect(wanted([evening()], [day('read', '2026-12-30', 'open')])).toHaveLength(1);
});

test('a passed one is wanted for as long as it may arrive late', () => {
  const at = (timeMinutes: number) => wanted([evening({ timeMinutes, remindBefore: 0 })]);
  expect(at(11 * 60 + 50)).toHaveLength(1);
  expect(at(11 * 60 + 45)).toEqual([]);
});

test('a repeating task has one for each day of 14, soonest first', () => {
  const list = times(wanted([evening({ repeatDays: 127 }), task('early', { repeatDays: 127, timeMinutes: 60, remindBefore: 0 })]));
  expect(list).toHaveLength(28);
  expect(list).toEqual([...list].sort());
  expect(list.at(-1)).toBe('2027-01-13T01:00');
  // The one of the day after the last comes a day before.
  expect(times(wanted([evening({ repeatDays: 127, timeMinutes: 60, remindBefore: 1440 })])).at(-1)).toBe('2027-01-13T01:00');
});

test('at most 50, the soonest', () => {
  const tasks = Array.from({ length: 5 }, (_, i) => task(`t${i}`, { repeatDays: 127, timeMinutes: 13 * 60 + i, remindBefore: 0 }));
  const list = wanted(tasks);
  expect(list).toHaveLength(50);
  expect(list.at(-1)!.id).toBe('task:t4:2027-01-08');
});

test('keeps to the clock of the time zone through a clock change', () => {
  const zone = { now: new Date('2027-03-13T12:00:00Z'), timeZone: 'America/New_York' };
  const at = (extra: Partial<Task>) => times(wanted([evening({ localDate: '2027-03-14', ...extra })], [], zone));
  // 2:30 is skipped that night, and 3:30 comes instead.
  expect(at({ timeMinutes: 150, remindBefore: 0 })).toEqual(['2027-03-14T07:30']);
  expect(at({ timeMinutes: 540, remindBefore: 1440 })).toEqual(['2027-03-13T14:00']);
  expect(at({ timeMinutes: 540, remindBefore: 60 })).toEqual(['2027-03-14T12:00']);
  const back = { now: new Date('2026-10-31T12:00:00Z'), timeZone: 'America/New_York' };
  expect(times(wanted([evening({ localDate: '2026-11-01', timeMinutes: 90, remindBefore: 0 })], [], back))).toEqual(['2026-11-01T05:30']);
});

describe('the missed notice', () => {
  const notice = { missedNotice: true };
  const ids = (tasks: Task[], days?: TaskDay[], over = {}) => wanted(tasks, days, { ...notice, ...over }).map((r) => r.id);
  const today = task('a', { localDate: '2026-12-30' });

  test('comes at 9:00 am after a day with open tasks, also ones without a time', () => {
    expect(wanted([today, task('b', { localDate: '2026-12-30' })], [day('b', '2026-12-30', 'done')], notice)).toEqual([
      {
        id: 'missed:2026-12-30',
        at: new Date('2026-12-31T09:00:00Z'),
        title: 'Missed tasks',
        body: '1 task was missed yesterday',
        path: '/tasks?day=2026-12-30',
      },
    ]);
    expect(wanted([today, task('b', { localDate: '2026-12-30' })], [], notice)[0].body).toBe('2 tasks were missed yesterday');
  });

  test('not when the day is finished, or when it is switched off', () => {
    expect(ids([today], [day('a', '2026-12-30', 'done')])).toEqual([]);
    expect(ids([today], [], { missedNotice: false })).toEqual([]);
  });

  test('before 9:00 am, yesterday’s is still to come', () => {
    const yesterday = task('a', { localDate: '2026-12-29' });
    expect(ids([yesterday], [], { now: new Date('2026-12-30T08:00:00Z') })).toEqual(['missed:2026-12-29']);
    expect(ids([yesterday])).toEqual([]);
  });
});
