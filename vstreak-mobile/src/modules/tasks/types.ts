/** `none` is what a cleared row holds: as a status it means exactly what no row means. */
export type DayStatus = 'done' | 'open' | 'moved' | 'skipped' | 'none';

export type TaskSource = 'manual' | 'assistant';

export type Task = {
  id: string;
  title: string;
  category: string;
  /** The day, or the first day of a series. */
  localDate: string;
  /** Minutes after midnight. */
  timeMinutes: number | null;
  /** One bit per weekday, Monday is 1. Null for a single task. */
  repeatDays: number | null;
  repeatUntil: string | null;
  remindBefore: number | null;
  tickOnWorkout: boolean;
  source: TaskSource;
};

/**
 * What happened to a task on one day. `doneAt` is set exactly when it is done. `dropped` says that the task was moved
 * away, skipped or deleted while it was unfinished, or, with `open`, that it was unticked after a day that already had
 * a dropped task was over. `missed` says that the day had already ended the streak: it was
 * dropped too late, or another task of that day was ticked late. Both stay whatever happens next, and only an undo takes them back.
 */
export type TaskDay = {
  taskId: string;
  localDate: string;
  status: DayStatus;
  doneAt: string | null;
  dropped: boolean;
  missed: boolean;
};

export type Occurrence = { task: Task; localDate: string; status: DayStatus | null };

/** `won` adds to the streak, `done` is all done without adding to it. */
export type DayMark = 'none' | 'planned' | 'done' | 'missed' | 'won';

/** `localDate` is the latest missed day, `times` how many there are. */
export type Missed = { task: Task; localDate: string; times: number };
