// Occurrences are calculated from the tasks; only what happened to one is stored.
import { addDays } from '@/core/dates';
import type { DayMark, DayStatus, Occurrence, Task, TaskDay } from '@/modules/tasks/types';

/** How far back the app loads what happened, and so how far back it can say anything about a day. */
export const HISTORY_DAYS = 365;

/** Monday is 1, Sunday 64. */
export const weekdayBit = (localDate: string): number => 1 << ((new Date(`${localDate}T00:00:00Z`).getUTCDay() + 6) % 7);

export function occursOn(task: Task, localDate: string): boolean {
  if (task.repeatDays === null) return localDate === task.localDate;
  if (localDate < task.localDate || (task.repeatUntil !== null && localDate > task.repeatUntil)) return false;
  return (task.repeatDays & weekdayBit(localDate)) !== 0;
}

const keyOf = (taskId: string, localDate: string) => `${taskId}:${localDate}`;

/** The stored state of an occurrence, null when there is none. */
export function statusLookup(days: TaskDay[]): (taskId: string, localDate: string) => DayStatus | null {
  const stored = new Map(days.filter((d) => d.status !== 'none').map((d) => [keyOf(d.taskId, d.localDate), d.status]));
  return (taskId, localDate) => stored.get(keyOf(taskId, localDate)) ?? null;
}

// Timed ones by time, then the others by title.
export const byTime = (a: Task, b: Task): number =>
  (a.timeMinutes ?? Infinity) - (b.timeMinutes ?? Infinity) || a.title.localeCompare(b.title);

function due(date: string, tasks: Task[], statusOf: ReturnType<typeof statusLookup>): Occurrence[] {
  return tasks
    .filter((task) => occursOn(task, date))
    .map((task) => ({ task, localDate: date, status: statusOf(task.id, date) }))
    .filter((o) => o.status !== 'moved')
    .sort((a, b) => byTime(a.task, b.task));
}

export const occurrencesOn = (date: string, tasks: Task[], days: TaskDay[]): Occurrence[] => due(date, tasks, statusLookup(days));

/** Missed before planned before done. A skipped occurrence leaves no mark. */
export function marksFor(dates: string[], tasks: Task[], days: TaskDay[], today: string): Record<string, DayMark> {
  const statusOf = statusLookup(days);
  const first = addDays(today, -HISTORY_DAYS);
  const markOf = (date: string): DayMark => {
    if (date < first) return 'none';
    const counted = due(date, tasks, statusOf).filter((o) => o.status !== 'skipped');
    if (counted.some((o) => o.status !== 'done')) return date < today ? 'missed' : 'planned';
    return counted.length > 0 ? 'done' : 'none';
  };
  return Object.fromEntries(dates.map((date) => [date, markOf(date)]));
}

/** Everything due that day is done. False when nothing was due. */
export function isDayFinished(date: string, tasks: Task[], days: TaskDay[]): boolean {
  const occurrences = occurrencesOn(date, tasks, days);
  return occurrences.length > 0 && occurrences.every((o) => o.status === 'done');
}
