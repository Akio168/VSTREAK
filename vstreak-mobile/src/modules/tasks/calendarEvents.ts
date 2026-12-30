import type { CalendarEvent } from '@/core/calendar/plan';
import { addDays, instantOf } from '@/core/dates';
import { occursOn, statusLookup } from '@/modules/tasks/occurrences';
import type { TaskState } from '@/modules/tasks/state';
import type { DayStatus, Task } from '@/modules/tasks/types';

/** As far back as a missed task can be ticked or moved, which changes its event. */
const DAYS_BACK = 30;
const SERIES_AHEAD = 30;
const SINGLE_AHEAD = 365;
/** A task has a time but no length. */
const LENGTH_MS = 30 * 60_000;

function datesOf(task: Task, today: string): string[] {
  const first = addDays(today, -DAYS_BACK);
  if (task.repeatDays === null) {
    return task.localDate >= first && task.localDate <= addDays(today, SINGLE_AHEAD) ? [task.localDate] : [];
  }
  return Array.from({ length: DAYS_BACK + 1 + SERIES_AHEAD }, (_, i) => addDays(first, i)).filter((date) => occursOn(task, date));
}

function eventOf(task: Task, localDate: string, status: DayStatus | null, timeZone: string): CalendarEvent {
  const title = status === 'done' ? `✓ ${task.title}` : task.title;
  if (task.timeMinutes === null) {
    const midnight = (date: string) => new Date(`${date}T00:00:00Z`);
    return { title, start: midnight(localDate), end: midnight(addDays(localDate, 1)), allDay: true };
  }
  const start = instantOf(localDate, task.timeMinutes, timeZone);
  return { title, start, end: new Date(start.getTime() + LENGTH_MS), allDay: false };
}

/** The tasks as events for the phone's calendar, without those that are moved or skipped. */
export function wantedEvents({ tasks, days }: TaskState, { today, timeZone }: { today: string; timeZone: string }): CalendarEvent[] {
  const statusOf = statusLookup(days);
  return tasks.flatMap((task) =>
    datesOf(task, today).flatMap((date) => {
      const status = statusOf(task.id, date);
      return status === 'moved' || status === 'skipped' ? [] : [eventOf(task, date, status, timeZone)];
    }),
  );
}
