// The functions the screens and, later, the assistant both use: no React and no network.
import type { ActionResult } from '@/core/actions';
import { addDays, localDateString } from '@/core/dates';
import type { WriteRequest } from '@/core/offline/writes';
import { xpWrite, type XpEvent } from '@/core/xp/events';
import { levelOf, type Level } from '@/core/xp/levels';
import { hasCategory } from '@/modules/tasks/categories';
import { dayWrite, taskWrite } from '@/modules/tasks/mappers';
import { missedDates, missedTasks } from '@/modules/tasks/missed';
import { byTime, isDayFinished, occurrencesOn, occursOn, statusLookup } from '@/modules/tasks/occurrences';
import { applyChange, type Change, type TaskState } from '@/modules/tasks/state';
import { dayResults, droppedDays, streakOf } from '@/modules/tasks/streak';
import type { DayStatus, Missed, Occurrence, Task, TaskDay } from '@/modules/tasks/types';

export type { Change, TaskState } from '@/modules/tasks/state';

const MAX_TITLE = 120;

export type ActionContext = { userId: string; now: Date; timeZone: string; source: Task['source']; newId: () => string };

export type TaskChanges = Partial<
  Pick<Task, 'title' | 'category' | 'localDate' | 'timeMinutes' | 'repeatDays' | 'remindBefore' | 'tickOnWorkout'>
>;
export type TaskInput = TaskChanges & { id?: string; title: string; category: string };

export type Destination = { localDate: string; timeMinutes: number | null };

// Reading.

export function getAgenda(
  state: TaskState,
  { from, to, today }: { from: string; to: string; today: string },
): { days: { date: string; occurrences: Occurrence[] }[]; missed: Missed[] } {
  const days = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    days.push({ date, occurrences: occurrencesOn(date, state.tasks, state.days) });
  }
  return { days, missed: missedTasks(state.tasks, state.days, today) };
}

/** The tasks that match, by first day. `from` and `to` keep those whose days overlap them. */
export function listTasks(
  state: TaskState,
  { text, category, from, to }: { text?: string; category?: string; from?: string; to?: string },
): Task[] {
  const wanted = text?.trim().toLowerCase() ?? '';
  const lastDay = (t: Task) => (t.repeatDays === null ? t.localDate : (t.repeatUntil ?? '9999-12-31'));
  return state.tasks
    .filter(
      (t) =>
        t.title.toLowerCase().includes(wanted) &&
        (category === undefined || t.category === category) &&
        (from === undefined || (lastDay(t) >= from && lastDay(t) >= t.localDate)) &&
        (to === undefined || t.localDate <= to),
    )
    .sort((a, b) => a.localDate.localeCompare(b.localDate) || byTime(a, b));
}

export function getProgress(state: TaskState, { xp, today }: { xp: number; today: string }): { xp: number; level: Level; streak: number } {
  return { xp, level: levelOf(xp), streak: streakOf({ ...state, today }) };
}

// Acting.

const refused = (message: string) => ({ ok: false, message }) as const;
const GONE = 'That task is no longer there.';
const PAST = 'Choose today or a later day.';
const UNTICK_FIRST = 'Untick it before moving it.';

const todayOf = (ctx: ActionContext) => localDateString(ctx.now, ctx.timeZone);
const later = (a: string, b: string) => (a > b ? a : b);
const findTask = (state: TaskState, id: string) => state.tasks.find((t) => t.id === id);
const whole = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;
// Adding no days turns 30 February into a day of March.
export const isDay = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && addDays(date, 0) === date;
// By code point, so that a character is never cut in half.
const cleanTitle = (title: string) => Array.from(title.trim()).slice(0, MAX_TITLE).join('');

/** What is wrong with the fields that are being set. The others are left as they are, however old. */
function problemOf(task: Task, set: TaskChanges, ctx: ActionContext): string | null {
  if (set.title !== undefined && task.title === '') return 'Enter a title.';
  if (set.category !== undefined && !hasCategory(task.category)) return 'Choose a category.';
  if (set.localDate !== undefined && !(isDay(task.localDate) && task.localDate >= todayOf(ctx))) return PAST;
  if (set.timeMinutes != null && !whole(set.timeMinutes, 0, 1439)) return 'Choose a time.';
  if (set.repeatDays != null && !whole(set.repeatDays, 1, 127)) return 'Choose the days it repeats on.';
  if (set.remindBefore != null) {
    if (task.timeMinutes === null) return 'Set a time to be reminded.';
    if (!whole(set.remindBefore, 0, 1440)) return 'Choose a reminder.';
  }
  return null;
}

const rowOf = (state: TaskState, taskId: string, localDate: string) =>
  state.days.find((d) => d.taskId === taskId && d.localDate === localDate);

/** The new row of a day, without a done time. What was dropped or missed before stays so. */
function dayRow(state: TaskState, taskId: string, localDate: string, status: DayStatus): TaskDay {
  const before = rowOf(state, taskId, localDate);
  return { taskId, localDate, status, doneAt: null, dropped: before?.dropped ?? false, missed: before?.missed ?? false };
}

/** The row of a day that an unfinished task leaves. If the day has already ended the streak, that is not repaired. */
function droppedRow(state: TaskState, taskId: string, localDate: string, status: DayStatus, today: string): TaskDay {
  const row = dayRow(state, taskId, localDate, status);
  const missed = row.missed || (localDate < today && dayResults(state)(localDate) === 'broken');
  return { ...row, dropped: true, missed };
}

/**
 * The writes of a change, in the order they must arrive, and the writes that put things back. XP events have no
 * undo: putting the day back stops them counting. A day that had no row is put back as `unstored`.
 */
function commit(
  state: TaskState,
  change: Partial<Change>,
  ctx: ActionContext,
  unstored: 'none' | 'open' = 'none',
): ActionResult<Change> {
  const value: Change = { tasks: [], removed: [], days: [], xp: [], ...change };
  const removed = value.removed.map((id) => findTask(state, id)!);
  const rowBefore = ({ taskId, localDate }: TaskDay): TaskDay => {
    const before = rowOf(state, taskId, localDate);
    return before && before.status !== 'none' ? before : dayRow(state, taskId, localDate, unstored);
  };
  const writes: WriteRequest[] = [
    ...value.tasks.map((t) => taskWrite(t, ctx.userId, null)),
    ...removed.map((t) => taskWrite(t, ctx.userId, ctx.now.toISOString())),
    ...value.days.map((d) => dayWrite(d, ctx.userId)),
    ...value.xp.map((e) => xpWrite(e, ctx.userId, ctx.newId)),
  ];
  const undo: WriteRequest[] = [
    ...value.tasks.map((t) => {
      const before = findTask(state, t.id);
      return before ? taskWrite(before, ctx.userId, null) : taskWrite(t, ctx.userId, ctx.now.toISOString());
    }),
    ...removed.map((t) => taskWrite(t, ctx.userId, null)),
    ...value.days.map((d) => dayWrite(rowBefore(d), ctx.userId)),
  ];
  return { ok: true, value, writes, undo };
}

export function createTask(input: TaskInput, ctx: ActionContext): ActionResult<Change> {
  const task: Task = {
    id: input.id ?? ctx.newId(),
    title: cleanTitle(input.title),
    category: input.category,
    localDate: input.localDate ?? todayOf(ctx),
    timeMinutes: input.timeMinutes ?? null,
    repeatDays: input.repeatDays ?? null,
    repeatUntil: null,
    remindBefore: input.remindBefore ?? null,
    tickOnWorkout: input.tickOnWorkout ?? false,
    source: ctx.source,
  };
  const problem = problemOf(task, { ...input, localDate: task.localDate }, ctx);
  if (problem) return refused(problem);
  return commit({ tasks: [], days: [], wonDays: [] }, { tasks: [task] }, ctx);
}

export function completeTask(state: TaskState, taskId: string, localDate: string, ctx: ActionContext): ActionResult<Change> {
  const task = findTask(state, taskId);
  if (!task) return refused(GONE);
  const today = todayOf(ctx);
  if (localDate > today) return refused('A task of a later day cannot be ticked.');
  const status = statusLookup(state.days)(taskId, localDate);
  if (status === 'done') return commit(state, {}, ctx);
  if (status === 'moved' || !occursOn(task, localDate)) return refused('That task is not on this day.');
  const days: TaskDay[] = [{ ...dayRow(state, taskId, localDate, 'done'), doneAt: ctx.now.toISOString() }];
  // Ticked late, nothing may be left undone on a day that had ended the streak, so a dropped row records that it did.
  if (localDate < today && dayResults(state)(localDate) === 'broken') {
    const record = days[0].dropped ? days[0] : state.days.find((d) => d.localDate === localDate && d.dropped);
    if (record === days[0]) record.missed = true;
    else if (record && !record.missed) days.push({ ...record, missed: true });
  }
  const xp: XpEvent[] = [{ source: 'task', refId: `${taskId}:${localDate}`, localDate }];
  const after = applyChange(state, { tasks: [], removed: [], days, xp: [] });
  const wins = localDate === today && !droppedDays(state.days).has(today) && isDayFinished(today, after.tasks, after.days);
  if (wins) xp.push({ source: 'day', refId: today, localDate: today });
  // Undoing the tick that won the day must leave it unticked, or the +50 would go on counting.
  return commit(state, { days, xp }, ctx, wins && !state.wonDays.includes(today) ? 'open' : 'none');
}

export function reopenTask(state: TaskState, taskId: string, localDate: string, ctx: ActionContext): ActionResult<Change> {
  if (!findTask(state, taskId)) return refused(GONE);
  if (statusLookup(state.days)(taskId, localDate) !== 'done') return commit(state, {}, ctx);
  const row = dayRow(state, taskId, localDate, 'open');
  // Once a day with a dropped task is over, the mark tells this untick from a task that was left undone.
  if (localDate < todayOf(ctx) && droppedDays(state.days).has(localDate)) row.dropped = true;
  return commit(state, { days: [row] }, ctx);
}

/**
 * The days of a task that `cut` takes away: its unticked ones, and today or a single task's own day when unfinished.
 * They are cleared, and dropped unless the task `stays` on that day. A day that has not come yet is only planned, so
 * nothing is dropped from it.
 */
function leaveDays(
  state: TaskState,
  task: Task,
  today: string,
  cut: (localDate: string) => boolean = () => true,
  stays: (localDate: string) => boolean = () => false,
): TaskDay[] {
  const statusOf = statusLookup(state.days);
  const open = state.days.filter((d) => d.taskId === task.id && d.status === 'open').map((d) => d.localDate);
  const due = (task.repeatDays === null ? [task.localDate] : [today]).filter(
    (date) => date <= today && occursOn(task, date) && statusOf(task.id, date) === null && !stays(date),
  );
  return [...open, ...due]
    .filter(cut)
    .map((date) =>
      date <= today && !stays(date) ? droppedRow(state, task.id, date, 'none', today) : dayRow(state, task.id, date, 'none'),
    );
}

/** A single task gets another day. A missed one leaves the record `moved` on its old day. */
function moveSingle(state: TaskState, before: Task, after: Task, ctx: ActionContext): ActionResult<Change> {
  if (after.localDate === before.localDate) return commit(state, { tasks: [after] }, ctx);
  const today = todayOf(ctx);
  const status = statusLookup(state.days)(before.id, before.localDate);
  if (status === 'done') return refused(UNTICK_FIRST);
  const missed = before.localDate < today && (status === null || status === 'open');
  const days = missed
    ? [droppedRow(state, before.id, before.localDate, 'moved', today)]
    : leaveDays(state, before, today);
  return commit(state, { tasks: [after], days }, ctx);
}

/** Ends a series, never later than it ended already, and never before the day before it starts. */
const endAt = (task: Task, last: string): Task => {
  const end = task.repeatUntil !== null && task.repeatUntil < last ? task.repeatUntil : last;
  // A change of time zone can leave a ticked series starting after today.
  return { ...task, repeatUntil: later(end, addDays(task.localDate, -1)) };
};

/** The last day a series keeps when it is ended: today if that is done, so that it cannot earn twice. */
function lastKept(state: TaskState, taskId: string, today: string): string {
  return statusLookup(state.days)(taskId, today) === 'done' ? today : addDays(today, -1);
}

/** A new repeat or first day for a series: past days stay with the old one, and a new one takes over. */
function reschedule(state: TaskState, before: Task, after: Task, ctx: ActionContext): ActionResult<Change> {
  const today = todayOf(ctx);
  const cut = lastKept(state, before.id, today);
  if (before.localDate > cut) {
    const keepsEnd = after.repeatDays !== null && before.repeatUntil !== null && before.repeatUntil >= after.localDate;
    const next = { ...after, repeatUntil: keepsEnd ? before.repeatUntil : null };
    return commit(state, { tasks: [next], days: leaveDays(state, before, today, (d) => !occursOn(next, d)) }, ctx);
  }
  const first = addDays(cut, 1);
  const localDate = after.localDate === before.localDate ? first : later(after.localDate, first);
  const next: Task = { ...after, id: ctx.newId(), localDate, repeatUntil: null, source: ctx.source };
  const days = leaveDays(state, before, today, (d) => d > cut, (d) => occursOn(next, d));
  // Unticked today stays unticked in the new series, or the +50 would count again.
  if (statusLookup(state.days)(before.id, today) === 'open' && occursOn(next, today)) days.push(dayRow(state, next.id, today, 'open'));
  return commit(state, { tasks: [endAt(before, cut), next], days }, ctx);
}

/** A single task starts to repeat. A day that is past, or done and not part of the repeat, stays as it is. */
function startSeries(state: TaskState, before: Task, after: Task, ctx: ActionContext): ActionResult<Change> {
  const today = todayOf(ctx);
  const done = statusLookup(state.days)(before.id, before.localDate) === 'done';
  const moved = after.localDate !== before.localDate;
  if (before.localDate >= today && (!done || (!moved && occursOn(after, before.localDate)))) {
    return commit(state, { tasks: [after], days: leaveDays(state, before, today, (d) => !occursOn(after, d)) }, ctx);
  }
  const first = done && before.localDate === today ? addDays(today, 1) : today;
  const localDate = moved ? later(after.localDate, first) : first;
  return commit(state, { tasks: [{ ...after, id: ctx.newId(), localDate, source: ctx.source }] }, ctx);
}

export function editTask(state: TaskState, taskId: string, changes: TaskChanges, ctx: ActionContext): ActionResult<Change> {
  const before = findTask(state, taskId);
  if (!before) return refused(GONE);
  // A form sends every field: only those that differ are changes.
  const set = Object.fromEntries(
    Object.entries(changes).filter(([key, value]) => value !== undefined && value !== before[key as keyof TaskChanges]),
  ) as TaskChanges;
  if (set.title !== undefined) set.title = cleanTitle(set.title);
  const after: Task = { ...before, ...set };
  if (after.timeMinutes === null && set.remindBefore === undefined) after.remindBefore = null;
  const problem = problemOf(after, set, ctx);
  if (problem) return refused(problem);
  if (set.localDate === undefined && set.repeatDays === undefined) return commit(state, { tasks: [after] }, ctx);
  if (before.repeatDays !== null) return reschedule(state, before, after, ctx);
  if (after.repeatDays !== null) return startSeries(state, before, after, ctx);
  return moveSingle(state, before, after, ctx);
}

export function moveTask(
  state: TaskState,
  taskId: string,
  localDate: string,
  to: Destination,
  ctx: ActionContext,
): ActionResult<Change> {
  const task = findTask(state, taskId);
  if (!task) return refused(GONE);
  const today = todayOf(ctx);
  const statusOf = statusLookup(state.days);
  const status = statusOf(taskId, localDate);
  if (status === 'done') return refused(UNTICK_FIRST);
  const series = task.repeatDays !== null;
  if (status === 'moved' || (series && status === 'skipped') || !occursOn(task, localDate)) {
    return refused('That task is not on this day.');
  }
  if (series && localDate >= today) return refused('Edit the series to change a day that has not passed.');
  const after: Task = {
    ...task,
    localDate: to.localDate,
    timeMinutes: to.timeMinutes,
    remindBefore: to.timeMinutes === null ? null : task.remindBefore,
  };
  const problem = problemOf(after, { localDate: to.localDate, timeMinutes: to.timeMinutes }, ctx);
  if (problem) return refused(problem);
  if (!series) return moveSingle(state, task, after, ctx);

  // The series goes on: one copy for the new day, and the missed days are cleared.
  const copy: Task = { ...after, id: ctx.newId(), repeatDays: null, repeatUntil: null, source: ctx.source };
  const missed = missedDates(task, statusOf, today);
  // The row of Missed stands for its latest day, and with it the older ones.
  const older = localDate === missed[0] ? missed.slice(1) : [];
  const days: TaskDay[] = [
    ...older.map((date) => droppedRow(state, taskId, date, 'skipped', today)).reverse(),
    droppedRow(state, taskId, localDate, 'moved', today),
  ];
  return commit(state, { tasks: [copy], days }, ctx);
}

/** The rows that clear a task from Missed. */
const skipMissed = (state: TaskState, task: Task, today: string): TaskDay[] =>
  missedDates(task, statusLookup(state.days), today)
    .map((localDate) => droppedRow(state, task.id, localDate, 'skipped', today))
    .reverse();

export function skipTask(state: TaskState, taskId: string, ctx: ActionContext): ActionResult<Change> {
  const task = findTask(state, taskId);
  if (!task) return refused(GONE);
  return commit(state, { days: skipMissed(state, task, todayOf(ctx)) }, ctx);
}

export function deleteTask(state: TaskState, taskId: string, ctx: ActionContext): ActionResult<Change> {
  const task = findTask(state, taskId);
  if (!task) return refused(GONE);
  const today = todayOf(ctx);
  const nothingDone = !state.days.some((d) => d.taskId === taskId && d.status === 'done');
  if (task.repeatDays === null || (task.localDate >= today && nothingDone)) {
    return commit(state, { removed: [taskId], days: leaveDays(state, task, today) }, ctx);
  }
  const cut = lastKept(state, taskId, today);
  const ended = endAt(task, cut);
  // An ended series keeps its past days, so its missed ones would otherwise stay in Missed.
  const days = [...skipMissed(state, task, today), ...leaveDays(state, task, today, (d) => d > cut)];
  return commit(state, { tasks: ended.repeatUntil === task.repeatUntil ? [] : [ended], days }, ctx);
}
