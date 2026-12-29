// Shared by this module's tests. Nothing in the app imports it.
import type { DayStatus, Task, TaskDay } from '@/modules/tasks/types';

/** A single task with no time, on Monday 28 December 2026. */
export const task = (id: string, extra: Partial<Task> = {}): Task => ({
  id,
  title: id,
  category: 'general',
  localDate: '2026-12-28',
  timeMinutes: null,
  repeatDays: null,
  repeatUntil: null,
  remindBefore: null,
  tickOnWorkout: false,
  source: 'manual',
  ...extra,
});

export const day = (
  taskId: string,
  localDate: string,
  status: DayStatus,
  dropped = status === 'moved' || status === 'skipped',
  missed = false,
): TaskDay => ({
  taskId,
  localDate,
  status,
  doneAt: status === 'done' ? `${localDate}T12:00:00.000Z` : null,
  dropped,
  missed,
});
