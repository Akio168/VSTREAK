// The loaded state, and what an action does to it.
import { POINTS, type XpEvent } from '@/core/xp/events';
import { countingWonDays } from '@/modules/tasks/streak';
import type { Task, TaskDay } from '@/modules/tasks/types';

/**
 * `tasks` are those that are not deleted. `days` also has the rows of deleted ones, whose done days still count.
 * `wonDays` are the days that have a +50 event.
 */
export type TaskState = { tasks: Task[]; days: TaskDay[]; wonDays: string[] };

/** What an action changes: tasks added or replaced, ids of deleted ones, day rows and XP events. */
export type Change = { tasks: Task[]; removed: string[]; days: TaskDay[]; xp: XpEvent[] };

const dayKey = (d: TaskDay) => `${d.taskId}:${d.localDate}`;

export function applyChange(state: TaskState, change: Change): TaskState {
  const tasks = new Map(state.tasks.map((t) => [t.id, t]));
  change.tasks.forEach((t) => tasks.set(t.id, t));
  change.removed.forEach((id) => tasks.delete(id));
  const days = new Map(state.days.map((d) => [dayKey(d), d]));
  change.days.forEach((d) => days.set(dayKey(d), d));
  const won = change.xp.filter((e) => e.source === 'day').map((e) => e.localDate);
  return { tasks: [...tasks.values()], days: [...days.values()], wonDays: [...new Set([...state.wonDays, ...won])] };
}

/**
 * The XP that counts among what is loaded, as the `xp_totals` view counts it. Older events are not loaded, so this
 * is for the difference an action makes, not for the total.
 */
export function countedXp({ tasks, days, wonDays }: TaskState): number {
  const done = days.filter((d) => d.status === 'done').length;
  return done * POINTS.task + countingWonDays(tasks, days, wonDays).size * POINTS.day;
}
