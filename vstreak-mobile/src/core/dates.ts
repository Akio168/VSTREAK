const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const DAY_MS = 24 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, '0');

function parse(localDate: string): [number, number, number] {
  const [y, m, d] = localDate.split('-').map(Number);
  return [y, m, d];
}

function format(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

/** The calendar date (YYYY-MM-DD) it is right now in the given IANA time zone. */
export function localDateString(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function addDays(localDate: string, days: number): string {
  const [y, m, d] = parse(localDate);
  return format(new Date(Date.UTC(y, m - 1, d + days)));
}

/** "2026-12". */
export function monthOf(localDate: string): string {
  return localDate.slice(0, 7);
}

export function addMonths(month: string, n: number): string {
  const [y, m] = parse(month);
  return format(new Date(Date.UTC(y, m - 1 + n, 1))).slice(0, 7);
}

/** The first and last day of a month, and how many days it has. */
export function monthRange(month: string): { start: string; end: string; days: number } {
  const [y, m] = parse(month);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { start: `${month}-01`, end: `${month}-${pad(days)}`, days };
}

/** Monday to Sunday week containing the given local date. */
export function weekRange(localDate: string): { start: string; end: string } {
  const [y, m, d] = parse(localDate);
  const dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  const daysBackToMonday = (dayOfWeek + 6) % 7;
  const start = addDays(localDate, -daysBackToMonday);
  return { start, end: addDays(start, 6) };
}

/** The profile's time zone when valid, otherwise the device's. */
export function resolveTimeZone(profileTimeZone: string | undefined | null): string {
  if (profileTimeZone && isValidTimeZone(profileTimeZone)) return profileTimeZone;
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

// Building one is slow, and planning reminders asks for many instants in one zone.
const clocks = new Map<string, Intl.DateTimeFormat>();

/** How far the clocks of a time zone are ahead of UTC at an instant, in milliseconds. */
function offsetAt(ms: number, timeZone: string): number {
  let clock = clocks.get(timeZone);
  if (!clock) {
    clock = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    clocks.set(timeZone, clock);
  }
  const parts = clock.formatToParts(new Date(ms));
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  const wall = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'));
  return wall - Math.floor(ms / 60_000) * 60_000;
}

/**
 * When the clocks of a time zone show this time. A time that a clock change repeats is the first of the two, and one
 * that it skips comes as much later as the clocks go forward.
 */
export function instantOf(localDate: string, minutes: number, timeZone: string): Date {
  const [y, m, d] = parse(localDate);
  const wall = Date.UTC(y, m - 1, d, 0, minutes);
  const before = wall - offsetAt(wall - DAY_MS, timeZone);
  const after = wall - offsetAt(wall + DAY_MS, timeZone);
  const at = [before, after].find((ms) => ms + offsetAt(ms, timeZone) === wall);
  return new Date(at ?? before);
}

/** "Today", "Yesterday", a weekday within the last week, otherwise the date, with the year if it differs from today's. */
export function dayLabel(localDate: string, today: string): string {
  const [y, m, d] = parse(localDate);
  const [ty, tm, td] = parse(today);
  const daysAgo = (Date.UTC(ty, tm - 1, td) - Date.UTC(y, m - 1, d)) / DAY_MS;
  if (daysAgo === 0) return 'Today';
  if (daysAgo === 1) return 'Yesterday';
  if (daysAgo > 1 && daysAgo < 7) return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  const date = `${d} ${MONTHS[m - 1]}`;
  return y === ty ? date : `${date} ${y}`;
}

/** "December 2026" for "2026-12". */
export function monthLabel(month: string): string {
  const [y, m] = parse(month);
  return `${MONTHS[m - 1]} ${y}`;
}

/** "Dec" for "2026-12". */
export function shortMonth(month: string): string {
  return MONTHS[parse(month)[1] - 1].slice(0, 3);
}

/** "26 Dec", with the year if it differs from today's. */
export function shortDate(localDate: string, today: string): string {
  const [y, , d] = parse(localDate);
  const date = `${d} ${shortMonth(monthOf(localDate))}`;
  return y === parse(today)[0] ? date : `${date} ${y}`;
}

/** "1 January 2026". */
export function fullDate(localDate: string): string {
  const [y, m, d] = parse(localDate);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** "Friday 25 December". */
export function longDate(localDate: string): string {
  const [y, m, d] = parse(localDate);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d} ${MONTHS[m - 1]}`;
}
