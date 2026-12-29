import { addDays } from '@/core/dates';
import { byTime, occursOn, statusLookup } from '@/modules/tasks/occurrences';
import type { Missed, Task, TaskDay } from '@/modules/tasks/types';

const LOOK_BACK = { single: 30, series: 7 };

/** The days of one task that ended without being done, moved or skipped, latest first, as far as it looks back. */
export function missedDates(task: Task, statusOf: ReturnType<typeof statusLookup>, today: string): string[] {
  const back = task.repeatDays === null ? LOOK_BACK.single : LOOK_BACK.series;
  return Array.from({ length: back }, (_, i) => addDays(today, -1 - i)).filter((date) => {
    const status = statusOf(task.id, date);
    return occursOn(task, date) && (status === null || status === 'open');
  });
}

/** One row for each task that has missed days, latest first. */
export function missedTasks(tasks: Task[], days: TaskDay[], today: string): Missed[] {
  const statusOf = statusLookup(days);
  return tasks
    .flatMap((task) => {
      const dates = missedDates(task, statusOf, today);
      return dates.length > 0 ? [{ task, localDate: dates[0], times: dates.length }] : [];
    })
    .sort((a, b) => b.localDate.localeCompare(a.localDate) || byTime(a.task, b.task));
}
