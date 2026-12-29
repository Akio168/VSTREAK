import type { WriteRequest } from '@/core/offline/writes';
import type { Change } from '@/modules/tasks/state';
import type { DayStatus, Task, TaskDay, TaskSource } from '@/modules/tasks/types';

export const TASK_COLUMNS =
  'id,title,category,local_date,time_minutes,repeat_days,repeat_until,remind_before,tick_on_workout,source';
export const TASK_DAY_COLUMNS = 'task_id,local_date,status,done_at,dropped,missed';

export type TaskRow = {
  id: string;
  title: string;
  category: string;
  local_date: string;
  time_minutes: number | null;
  repeat_days: number | null;
  repeat_until: string | null;
  remind_before: number | null;
  tick_on_workout: boolean;
  source: TaskSource;
};

export type TaskDayRow = {
  task_id: string;
  local_date: string;
  status: DayStatus;
  done_at: string | null;
  dropped: boolean;
  missed: boolean;
};

export const rowToTask = (r: TaskRow): Task => ({
  id: r.id,
  title: r.title,
  category: r.category,
  localDate: r.local_date,
  timeMinutes: r.time_minutes,
  repeatDays: r.repeat_days,
  repeatUntil: r.repeat_until,
  remindBefore: r.remind_before,
  tickOnWorkout: r.tick_on_workout,
  source: r.source,
});

export const rowToDay = (r: TaskDayRow): TaskDay => ({
  taskId: r.task_id,
  localDate: r.local_date,
  status: r.status,
  // The database writes "+00:00" and the app "Z".
  doneAt: r.done_at === null ? null : new Date(r.done_at).toISOString(),
  dropped: r.dropped,
  missed: r.missed,
});

// Every column is named: Postgres checks the NOT NULL ones even for an update, and a missing `deleted_at` would stay.
export const taskWrite = (task: Task, userId: string, deletedAt: string | null): WriteRequest => ({
  table: 'tasks',
  row: {
    id: task.id,
    user_id: userId,
    title: task.title,
    category: task.category,
    local_date: task.localDate,
    time_minutes: task.timeMinutes,
    repeat_days: task.repeatDays,
    repeat_until: task.repeatUntil,
    remind_before: task.remindBefore,
    tick_on_workout: task.tickOnWorkout,
    source: task.source,
    deleted_at: deletedAt,
  },
});

export const dayWrite = (day: TaskDay, userId: string): WriteRequest => ({
  table: 'task_days',
  row: {
    task_id: day.taskId,
    local_date: day.localDate,
    user_id: userId,
    status: day.status,
    done_at: day.doneAt,
    dropped: day.dropped,
    missed: day.missed,
  },
  onConflict: 'task_id,local_date',
});

/** What the undo writes of an action change in the loaded state. They never add XP. */
export function changeOf(writes: WriteRequest[]): Change {
  const change: Change = { tasks: [], removed: [], days: [], xp: [] };
  for (const { table, row } of writes) {
    if (table === 'task_days') change.days.push(rowToDay(row as TaskDayRow));
    else if (table === 'tasks' && row.deleted_at === null) change.tasks.push(rowToTask(row as TaskRow));
    else if (table === 'tasks') change.removed.push(row.id as string);
  }
  return change;
}
