import { calendarRows, dayText, minutesOfDay, pageTo, repeatText, timeText, weekTitle } from '@/modules/tasks/components/format';

test('times read on a twelve hour clock', () => {
  expect([0, 9 * 60 + 5, 12 * 60, 23 * 60 + 59].map(timeText)).toEqual(['12:00 am', '9:05 am', '12:00 pm', '11:59 pm']);
});

test('the time of day is that of the profile’s zone, not the phone’s', () => {
  const now = Date.parse('2026-12-30T16:30:00Z');
  expect(minutesOfDay(now, 'UTC')).toBe(16 * 60 + 30);
  expect(minutesOfDay(now, 'Asia/Singapore')).toBe(30);
});

test('a repeat is named, with a run of days as a range', () => {
  expect([127, 31, 21, 3].map(repeatText)).toEqual(['Daily', 'Mon–Fri', 'Mon, Wed, Fri', 'Mon, Tue']);
});

test('days read as today, tomorrow or a short date', () => {
  expect(['2026-12-30', '2026-12-31', '2027-01-04'].map((d) => dayText(d, '2026-12-30'))).toEqual([
    'Today',
    'Tomorrow',
    'Mon 4 Jan 2027',
  ]);
});

test('a week runs Monday to Sunday and a month is padded to whole weeks', () => {
  expect(weekTitle('2026-12-30', '2026-12-30')).toBe('28 Dec – 3 Jan 2027');
  const month = calendarRows('month', '2026-12-30');
  expect(month[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  expect(month.every((week) => week.length === 7)).toBe(true);
});

test('paging keeps the weekday or day of the month, and stops at the first loaded day', () => {
  expect(pageTo('week', '2026-12-30', 1, '2025-12-30')).toBe('2027-01-06');
  expect(pageTo('month', '2027-01-31', 1, '2025-12-30')).toBe('2027-02-28');
  expect(pageTo('week', '2026-01-07', -1, '2026-01-01')).toBe('2026-01-01');
  expect(pageTo('week', '2026-01-01', -1, '2026-01-01')).toBeNull();
  expect(pageTo('month', '2026-01-15', -1, '2026-01-01')).toBeNull();
});
