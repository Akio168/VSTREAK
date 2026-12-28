import { addDays } from '@/core/dates';
import { HISTORY_DAYS, occursOn } from '@/modules/tasks/occurrences';
import type { Task, TaskDay } from '@/modules/tasks/types';

type StreakInput = {
  tasks: Task[];
  days: TaskDay[];
  /** The days that have a +50 event. */
  wonDays: string[];
  today: string;
};

/** The days that an unfinished task was moved away from, skipped on or deleted from, also when it is deleted now. */
export const droppedDays = (days: TaskDay[]): Set<string> => new Set(days.filter((d) => d.dropped).map((d) => d.localDate));

/** The days whose +50 counts: nothing was dropped from them and nothing is unticked, deleted tasks aside. */
export function countingWonDays(tasks: Task[], days: TaskDay[], wonDays: string[]): Set<string> {
  const live = new Set(tasks.map((t) => t.id));
  const unticked = new Set(days.filter((d) => d.status === 'open' && live.has(d.taskId)).map((d) => d.localDate));
  const dropped = droppedDays(days);
  return new Set(wonDays.filter((date) => !unticked.has(date) && !dropped.has(date)));
}

/**
 * The won days in a row, up to today. A day with nothing due, or with a dropped task, neither adds nor breaks, and
 * today does not break the streak before it ends.
 */
export function streakOf({ tasks, days, wonDays, today }: StreakInput): number {
  const live = new Set(tasks.map((t) => t.id));
  // A row also says that something was due, when its series has since been changed.
  const stored = new Set(days.filter((d) => d.status !== 'none' && live.has(d.taskId)).map((d) => d.localDate));
  const won = countingWonDays(tasks, days, wonDays);
  const dropped = droppedDays(days);

  let streak = 0;
  for (let back = 0; back <= HISTORY_DAYS; back++) {
    const date = addDays(today, -back);
    if (won.has(date)) streak++;
    else if (date !== today && !dropped.has(date) && (stored.has(date) || tasks.some((t) => occursOn(t, date)))) break;
  }
  return streak;
}
