import { addDays, addMonths, monthOf, monthRange, shortDate, weekRange } from '@/core/dates';

/** The reminder of a day before, which is not counted in minutes when the clocks change. */
export const DAY_BEFORE = 1440;

const SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Monday is 0. */
export const weekdayIndex = (localDate: string) => (new Date(`${localDate}T00:00:00Z`).getUTCDay() + 6) % 7;

/** "6:00 pm". */
export function timeText(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
}

/** Minutes after midnight in the given time zone. */
export function minutesOfDay(nowMs: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(
    new Date(nowMs),
  );
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value);
  return (get('hour') % 24) * 60 + get('minute');
}

/** "Daily", "Mon–Fri", "Mon, Wed, Fri". */
export function repeatText(mask: number): string {
  if (mask === 127) return 'Daily';
  const chosen = SHORT.map((_, i) => i).filter((i) => mask & (1 << i));
  const inARow = chosen.length > 2 && chosen[chosen.length - 1] - chosen[0] === chosen.length - 1;
  return inARow ? `${SHORT[chosen[0]]}–${SHORT[chosen[chosen.length - 1]]}` : chosen.map((i) => SHORT[i]).join(', ');
}

/** What a task offers, in minutes before its time. Null is no reminder. */
export const REMINDERS: readonly { value: number | null; label: string }[] = [
  { value: null, label: 'None' },
  { value: 0, label: 'At the time' },
  { value: 10, label: '10 min before' },
  { value: 30, label: '30 min before' },
  { value: 60, label: '1 hour before' },
  { value: DAY_BEFORE, label: '1 day before' },
];

/** The assistant may have set one that is not offered. */
export const reminderText = (minutes: number | null) =>
  REMINDERS.find((r) => r.value === minutes)?.label ?? `${minutes} min before`;

/** "Today", "Tomorrow", otherwise "Thu 31 Dec", with the year if it differs from today's. */
export function dayText(localDate: string, today: string): string {
  if (localDate === today) return 'Today';
  if (localDate === addDays(today, 1)) return 'Tomorrow';
  return `${SHORT[weekdayIndex(localDate)]} ${shortDate(localDate, today)}`;
}

export type CalendarMode = 'week' | 'month';

/** "28 Dec – 3 Jan". */
export function weekTitle(selected: string, today: string): string {
  const { start, end } = weekRange(selected);
  return `${shortDate(start, today)} – ${shortDate(end, today)}`;
}

/** The days that are shown, in rows of seven from Monday. Null is a place of another month. */
export function calendarRows(mode: CalendarMode, selected: string): (string | null)[][] {
  if (mode === 'week') {
    const { start } = weekRange(selected);
    return [Array.from({ length: 7 }, (_, i) => addDays(start, i))];
  }
  const { start, days } = monthRange(monthOf(selected));
  const cells: (string | null)[] = [
    ...Array<null>(weekdayIndex(start)).fill(null),
    ...Array.from({ length: days }, (_, i) => addDays(start, i)),
  ];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/**
 * The day to select one week or month before or after the selected one, never before `first`. Null when that whole
 * week or month lies before it.
 */
export function pageTo(mode: CalendarMode, selected: string, step: -1 | 1, first: string): string | null {
  if (mode === 'week') {
    const next = addDays(selected, step * 7);
    if (weekRange(next).end < first) return null;
    return next < first ? first : next;
  }
  const month = addMonths(monthOf(selected), step);
  const { end, days } = monthRange(month);
  if (end < first) return null;
  const next = `${month}-${String(Math.min(Number(selected.slice(8)), days)).padStart(2, '0')}`;
  return next < first ? first : next;
}
