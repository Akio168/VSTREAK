import { planReminders, type Reminder } from '@/core/reminders/plan';

const now = new Date('2026-12-30T09:00:00Z');
const at = (time: string) => new Date(`2026-12-30T${time}:00Z`);
const reminder = (id: string, time = '10:00', extra: Partial<Reminder> = {}): Reminder => ({
  id,
  at: at(time),
  title: id,
  body: time,
  path: '/tasks',
  ...extra,
});
const waiting = (id: string, time = '10:00') => ({ id, at: at(time).getTime(), title: id, body: time });

test('adds what is missing and cancels what is no longer wanted', () => {
  const a = reminder('task:a');
  expect(planReminders([a, reminder('task:b')], [waiting('task:b'), waiting('task:c'), waiting('missed:d')], now)).toEqual({
    add: [a],
    cancel: ['task:c', 'missed:d'],
  });
});

test('adds a changed one again under its identifier', () => {
  const changed = [reminder('task:a', '11:00'), reminder('task:b', '10:00', { title: 'New' }), reminder('task:c', '10:00', { body: 'New' })];
  expect(planReminders(changed, ['task:a', 'task:b', 'task:c'].map((id) => waiting(id)), now)).toEqual({ add: changed, cancel: [] });
});

test('plans one again whose time is not known', () => {
  const a = reminder('task:a');
  expect(planReminders([a], [{ ...waiting('task:a'), at: NaN }], now)).toEqual({ add: [a], cancel: [] });
});

test('leaves notifications of others alone', () => {
  expect(planReminders([], [waiting('other')], now)).toEqual({ add: [], cancel: [] });
});

test('does not add one whose time has passed, and lets a late one arrive while it is wanted', () => {
  expect(planReminders([reminder('task:a', '09:00')], [], now)).toEqual({ add: [], cancel: [] });
  expect(planReminders([reminder('task:a', '08:59')], [waiting('task:a', '08:59')], now)).toEqual({ add: [], cancel: [] });
  expect(planReminders([], [waiting('task:a', '08:59')], now).cancel).toEqual(['task:a']);
});

test('cancels one that was moved to a time that has passed', () => {
  expect(planReminders([reminder('task:a', '08:59')], [waiting('task:a', '18:00')], now)).toEqual({ add: [], cancel: ['task:a'] });
});
