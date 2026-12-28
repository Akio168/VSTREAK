import { monthLabel, shortDate, shortMonth, addDays, addMonths, dayLabel, fullDate, isValidTimeZone, localDateString, longDate, monthOf, monthRange, resolveTimeZone, weekRange } from '@/core/dates';

describe('localDateString', () => {
  const instant = new Date('2026-01-01T02:00:00Z');

  test('uses the time zone, not UTC', () => {
    expect(localDateString(instant, 'America/Los_Angeles')).toBe('2025-12-31');
    expect(localDateString(instant, 'Asia/Tokyo')).toBe('2026-01-01');
    expect(localDateString(instant, 'UTC')).toBe('2026-01-01');
  });

  test('throws for an invalid time zone', () => {
    expect(() => localDateString(instant, 'Not/AZone')).toThrow();
  });
});

describe('isValidTimeZone', () => {
  test('accepts IANA names and rejects junk', () => {
    expect(isValidTimeZone('Europe/London')).toBe(true);
    expect(isValidTimeZone('Not/AZone')).toBe(false);
  });
});

describe('addDays', () => {
  test('crosses month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-21', 0)).toBe('2026-12-21');
  });
});

describe('weekRange', () => {
  test('a Monday starts its own week', () => {
    expect(weekRange('2026-12-21')).toEqual({ start: '2026-12-21', end: '2026-12-27' });
  });

  test('a Sunday belongs to the week that began the previous Monday', () => {
    expect(weekRange('2026-12-27')).toEqual({ start: '2026-12-21', end: '2026-12-27' });
  });

  test('a midweek day maps to its Monday to Sunday', () => {
    expect(weekRange('2026-12-24')).toEqual({ start: '2026-12-21', end: '2026-12-27' });
  });

  test('works across a year boundary', () => {
    expect(weekRange('2027-01-01')).toEqual({ start: '2026-12-28', end: '2027-01-03' });
  });
});

describe('resolveTimeZone', () => {
  test('uses a valid profile time zone', () => {
    expect(resolveTimeZone('Asia/Tokyo')).toBe('Asia/Tokyo');
  });

  test('falls back to the device zone for a missing or invalid value', () => {
    const device = Intl.DateTimeFormat().resolvedOptions().timeZone;
    expect(resolveTimeZone(undefined)).toBe(device);
    expect(resolveTimeZone(null)).toBe(device);
    expect(resolveTimeZone('Not/AZone')).toBe(device);
  });
});

describe('dayLabel', () => {
  const today = '2026-12-25'; // a Friday

  test.each([
    ['2026-12-25', 'Today'],
    ['2026-12-24', 'Yesterday'],
    ['2026-12-23', 'Wednesday'],
    ['2026-12-19', 'Saturday'],
    ['2026-12-18', '18 December'],
    ['2025-12-25', '25 December 2025'],
    ['2026-12-26', '26 December'],
  ])('%s is %s', (date, label) => {
    expect(dayLabel(date, today)).toBe(label);
  });

  test('names the weekday across a year boundary', () => {
    expect(dayLabel('2026-12-31', '2027-01-02')).toBe('Thursday');
  });
});

test.each([
  ['2026-12-25', 'Friday 25 December'],
  ['2027-01-03', 'Sunday 3 January'],
])('longDate(%s) is %s', (date, text) => {
  expect(longDate(date)).toBe(text);
});

test('fullDate names the day, month and year', () => {
  expect(fullDate('2026-01-01')).toBe('1 January 2026');
});

describe('months', () => {
  test('monthOf is the year and month of a date', () => {
    expect(monthOf('2026-12-28')).toBe('2026-12');
  });

  test('addMonths crosses years both ways', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
    expect(addMonths('2026-12', -11)).toBe('2026-01');
    expect(addMonths('2026-12', 0)).toBe('2026-12');
  });

  test('monthRange gives the first day, the last day and the length, leap years included', () => {
    expect(monthRange('2026-12')).toEqual({ start: '2026-12-01', end: '2026-12-31', days: 31 });
    expect(monthRange('2026-02')).toEqual({ start: '2026-02-01', end: '2026-02-28', days: 28 });
    expect(monthRange('2028-02')).toEqual({ start: '2028-02-01', end: '2028-02-29', days: 29 });
  });
});

test('names months and short dates, with the year only when it is not this one', () => {
  expect(monthLabel('2026-12')).toBe('December 2026');
  expect(shortMonth('2026-01')).toBe('Jan');
  expect(shortDate('2026-12-06', '2026-12-28')).toBe('6 Dec');
  expect(shortDate('2025-12-26', '2026-01-02')).toBe('26 Dec 2025');
});
