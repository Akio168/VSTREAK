import { wantedEvents } from '@/modules/tasks/calendarEvents';
import { day, task } from '@/modules/tasks/fixtures';
import type { Task, TaskDay } from '@/modules/tasks/types';

const TODAY = '2026-12-30';
const wanted = (tasks: Task[], days: TaskDay[] = [], timeZone = 'UTC') =>
  wantedEvents({ tasks, days, wonDays: [] }, { today: TODAY, timeZone });
const on = (localDate: string, extra: Partial<Task> = {}) => task('read', { title: 'Read', localDate, ...extra });
const dates = (list: { start: Date }[]) => list.map((e) => e.start.toISOString().slice(0, 10));

test('a task with a time is half an hour at that time in the time zone', () => {
  expect(wanted([on(TODAY, { timeMinutes: 21 * 60 })], [], 'Asia/Singapore')).toEqual([
    { title: 'Read', start: new Date('2026-12-30T13:00:00Z'), end: new Date('2026-12-30T13:30:00Z'), allDay: false },
  ]);
});

test('one without a time takes the whole day, which the phone counts in UTC', () => {
  expect(wanted([on(TODAY)], [], 'Asia/Singapore')).toEqual([
    { title: 'Read', start: new Date('2026-12-30T00:00:00Z'), end: new Date('2026-12-31T00:00:00Z'), allDay: true },
  ]);
});

test('keeps to the clock of the time zone through a clock change', () => {
  const daily = { repeatDays: 127, timeMinutes: 9 * 60 };
  const list = wantedEvents(
    { tasks: [on('2027-03-13', { ...daily, repeatUntil: '2027-03-14' })], days: [], wonDays: [] },
    { today: '2027-03-13', timeZone: 'America/New_York' },
  );
  expect(list.map((e) => e.start.toISOString().slice(0, 16))).toEqual(['2027-03-13T14:00', '2027-03-14T13:00']);
});

test('a done one has a tick, an unticked one has none', () => {
  expect(wanted([on(TODAY)], [day('read', TODAY, 'done')])[0].title).toBe('✓ Read');
  expect(wanted([on(TODAY)], [day('read', TODAY, 'open')])[0].title).toBe('Read');
});

test.each(['skipped', 'moved'] as const)('a %s one leaves, and the others of its series stay', (status) => {
  const series = on(TODAY, { repeatDays: 127, repeatUntil: '2027-01-01' });
  expect(dates(wanted([series], [day('read', '2026-12-31', status)]))).toEqual(['2026-12-30', '2027-01-01']);
});

test('a repeating task goes 30 days ahead and 30 back, on its days', () => {
  const list = dates(wanted([on('2026-01-01', { repeatDays: 127 })]));
  expect([list[0], list.at(-1), list.length]).toEqual(['2026-11-30', '2027-01-29', 61]);
  // Wednesdays, from its first day.
  expect(dates(wanted([on('2026-12-23', { repeatDays: 4, repeatUntil: '2027-01-08' })]))).toEqual(['2026-12-23', '2026-12-30', '2027-01-06']);
});

test('a single task goes a year ahead and 30 days back', () => {
  const list = ['2026-11-29', '2026-11-30', '2027-12-30', '2027-12-31'].map((date) => on(date));
  expect(dates(wanted(list))).toEqual(['2026-11-30', '2027-12-30']);
});
