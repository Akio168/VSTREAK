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

/**
 * The won days in a row, up to today. A day is won while its +50 counts: nothing on it is unticked. A day with
 * nothing due neither adds nor breaks, and today does not break the streak before it ends.
 */
export function streakOf({ tasks, days, wonDays, today }: StreakInput): number {
  const live = new Set(tasks.map((t) => t.id));
  // Rows of deleted tasks count for nothing.
  const rows = days.filter((d) => live.has(d.taskId) && d.status !== 'none');
  const unticked = new Set(rows.filter((d) => d.status === 'open').map((d) => d.localDate));
  // A row also says that something was due, for a task that has since been moved.
  const stored = new Set(rows.map((d) => d.localDate));
  const won = new Set(wonDays);

  let streak = 0;
  for (let back = 0; back <= HISTORY_DAYS; back++) {
    const date = addDays(today, -back);
    if (won.has(date) && !unticked.has(date)) streak++;
    else if (date !== today && (stored.has(date) || tasks.some((t) => occursOn(t, date)))) break;
  }
  return streak;
}
