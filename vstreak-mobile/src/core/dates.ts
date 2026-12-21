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
