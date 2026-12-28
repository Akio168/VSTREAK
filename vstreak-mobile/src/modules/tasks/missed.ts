import { addDays } from '@/core/dates';
import { byTime, occursOn, statusLookup } from '@/modules/tasks/occurrences';
import type { Missed, Task, TaskDay } from '@/modules/tasks/types';

const LOOK_BACK = { single: 30, series: 7 };

/** What ended without being done, moved or skipped: one row for each task, latest first. */
export function missedTasks(tasks: Task[], days: TaskDay[], today: string): Missed[] {
  const statusOf = statusLookup(days);
  const isMissed = (task: Task, date: string) => {
    const status = statusOf(task.id, date);
    return occursOn(task, date) && (status === null || status === 'open');
  };
  return tasks
    .flatMap((task) => {
      const back = task.repeatDays === null ? LOOK_BACK.single : LOOK_BACK.series;
      const dates = Array.from({ length: back }, (_, i) => addDays(today, -1 - i)).filter((date) => isMissed(task, date));
      return dates.length > 0 ? [{ task, localDate: dates[0], times: dates.length }] : [];
    })
    .sort((a, b) => b.localDate.localeCompare(a.localDate) || byTime(a.task, b.task));
}
