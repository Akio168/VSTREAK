import { addDays, isValidTimeZone, localDateString, resolveTimeZone, weekRange } from '@/core/dates';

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
