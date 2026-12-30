import { addDays } from '@/core/dates';
import { HISTORY_DAYS, occursOn, statusLookup } from '@/modules/tasks/occurrences';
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

export type DayResult = 'won' | 'neutral' | 'broken';

/**
 * What a day does to the streak once it is over. A missed day breaks it, whatever happened to the task afterwards.
 * A day with nothing due neither adds nor breaks, and neither does a day with a dropped task, unless another task
 * of that day was undone when it ended. One that is `open` and dropped was only unticked after that.
 */
export function dayResults({ tasks, days, wonDays }: Omit<StreakInput, 'today'>): (date: string) => DayResult {
  const won = countingWonDays(tasks, days, wonDays);
  const missed = new Set(days.filter((d) => d.missed).map((d) => d.localDate));
  const dropped = droppedDays(days);
  // A row also says that something was due, when its series has since been changed or its task deleted.
  const stored = new Set(days.filter((d) => d.status !== 'none').map((d) => d.localDate));
  const statusOf = statusLookup(days);
  const untickedLate = new Set(days.filter((d) => d.status === 'open' && d.dropped).map((d) => `${d.taskId}:${d.localDate}`));
  const leftUndone = (date: string) =>
    tasks.some(
      (t) => occursOn(t, date) && !untickedLate.has(`${t.id}:${date}`) && [null, 'open'].includes(statusOf(t.id, date)),
    );
  return (date) => {
    if (won.has(date)) return 'won';
    if (missed.has(date)) return 'broken';
    if (dropped.has(date)) return leftUndone(date) ? 'broken' : 'neutral';
    return stored.has(date) || tasks.some((t) => occursOn(t, date)) ? 'broken' : 'neutral';
  };
}

/** The won days in a row, up to today, which does not break the streak before it ends. */
export function streakOf({ today, ...state }: StreakInput): number {
  const resultOf = dayResults(state);
  let streak = 0;
  for (let back = 0; back <= HISTORY_DAYS; back++) {
    const date = addDays(today, -back);
    const result = resultOf(date);
    if (result === 'won') streak++;
    else if (result === 'broken' && date !== today) break;
  }
  return streak;
}
