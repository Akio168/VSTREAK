// What the assistant can do with tasks. Each tool works from what is loaded when it is called.
import { defineTool, MAX_ROWS, refuse } from '@/core/assistant/tool';
import type { Card, Done, ModuleTool, Prepared } from '@/core/assistant/types';
import type { ActionResult } from '@/core/actions';
import { addDays, dayLabel, localDateString } from '@/core/dates';
import {
  completeTask,
  createTask,
  deleteTask,
  editTask,
  getAgenda,
  getProgress,
  listTasks,
  moveTask,
  reopenTask,
  skipTask,
  type ActionContext,
  type Change,
  type TaskChanges,
  type TaskState,
} from '@/modules/tasks/api';
import { categoryOf, TASK_CATEGORIES } from '@/modules/tasks/categories';
import { dayText, reminderText, repeatText, timeText } from '@/modules/tasks/components/format';
import { missedText } from '@/modules/tasks/components/MissedList';
import { clearNotice } from '@/modules/tasks/components/notice';
import type { useTaskActions } from '@/modules/tasks/hooks/useTaskActions';
import { dayWrite, taskWrite } from '@/modules/tasks/mappers';
import { missedTasks } from '@/modules/tasks/missed';
import { HISTORY_DAYS } from '@/modules/tasks/occurrences';
import type { Occurrence, Task } from '@/modules/tasks/types';
import { icons } from '@/ui/Icon';

export type TaskSourceData = {
  /** Undefined while they are not loaded. */
  state: () => TaskState | undefined;
  xp: () => number | undefined;
  /** For trying an action before it is done. */
  context: () => ActionContext;
  actions: ReturnType<typeof useTaskActions>;
  /** Whether it is known that notifications are switched off. */
  remindersOff: boolean;
  /** Shows the phone's question, if it still may. True when reminders are allowed. */
  askReminders: () => Promise<boolean>;
};

const LOADING = 'The tasks are still loading. Try again in a moment.';
const GONE = 'There is no task with that id.';
const CHANGED = 'This has changed since it was shown. Nothing was done.';
const NO_CHANGE = 'That changes nothing.';
const TOO_OLD = 'Only the last year is known.';
const REMINDERS_OFF = 'Notifications are off for VSTREAK, so this reminder will not arrive.';
const MAX_DAYS = 31;

const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
type Weekday = (typeof WEEKDAYS)[number];

const idArg = { type: 'string', description: 'The id from list_tasks or get_agenda.' } as const;
const dateArg = { type: 'string', format: 'date' } as const;
const categoryArg = { type: 'string', enum: TASK_CATEGORIES.map((c) => c.id) } as const;
const timeArg = { type: ['string', 'null'], format: 'time', description: 'HH:MM, 24 hours. Null for no time.' } as const;
const fields = {
  title: { type: 'string' },
  category: categoryArg,
  date: { ...dateArg, description: 'The day, or the first day of a repeating task. Today or later.' },
  time: timeArg,
  repeat: { type: ['array', 'null'], items: { type: 'string', enum: WEEKDAYS }, description: 'The weekdays it repeats on. Null for once.' },
  remindBefore: {
    type: ['integer', 'null'],
    minimum: 0,
    maximum: 1440,
    description: 'Minutes before its time to remind. Needs a time. Null for no reminder.',
  },
  tickOnWorkout: { type: 'boolean', description: 'Tick it when a workout is finished that day.' },
} as const;
type Fields = {
  title?: string;
  category?: string;
  date?: string;
  time?: string | null;
  repeat?: Weekday[] | null;
  remindBefore?: number | null;
  tickOnWorkout?: boolean;
};

const minutesOf = (time: string | null) => (time === null ? null : Number(time.slice(0, 2)) * 60 + Number(time.slice(3)));
const clockOf = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const maskOf = (days: Weekday[] | null) => days && days.reduce((mask, d) => mask | (1 << WEEKDAYS.indexOf(d)), 0);

/** What was not given stays undefined, and so unchanged. */
const changesOf = ({ title, category, date, time, repeat, remindBefore, tickOnWorkout }: Fields): TaskChanges => ({
  title,
  category,
  localDate: date,
  timeMinutes: time === undefined ? undefined : minutesOf(time),
  repeatDays: repeat === undefined ? undefined : maskOf(repeat),
  remindBefore,
  tickOnWorkout,
});

const taskData = (t: Task) => ({
  id: t.id,
  title: t.title,
  category: categoryOf(t.category).id,
  /** The first day of a repeating task. */
  date: t.localDate,
  time: t.timeMinutes === null ? null : clockOf(t.timeMinutes),
  repeat: t.repeatDays === null ? null : WEEKDAYS.filter((_, i) => t.repeatDays! & (1 << i)),
  repeatUntil: t.repeatUntil,
  remindBefore: t.remindBefore,
  tickOnWorkout: t.tickOnWorkout,
});

const occurrenceData = ({ task, localDate, status }: Occurrence, today: string) => ({
  id: task.id,
  title: task.title,
  category: categoryOf(task.category).id,
  date: localDate,
  time: task.timeMinutes === null ? null : clockOf(task.timeMinutes),
  repeats: task.repeatDays !== null,
  status: status === 'done' || status === 'skipped' ? status : localDate < today ? 'missed' : 'open',
});

const arrow = (before: string, after: string) => (before === after ? before : `${before} → ${after}`);
const dayOf = (date: string, today: string) => (dayLabel(date, today) === 'Yesterday' ? 'Yesterday' : dayText(date, today));

/** "Today, 6:00 pm", or "Mon–Fri, 6:00 pm" with the first day while it is still to come. */
function whenText(t: Task, today: string): string {
  const time = t.timeMinutes === null ? '' : `, ${timeText(t.timeMinutes)}`;
  if (t.repeatDays === null) return `${dayOf(t.localDate, today)}${time}`;
  return `${repeatText(t.repeatDays)}${time}${t.localDate > today ? ` from ${dayOf(t.localDate, today)}` : ''}`;
}

const reminderPart = (t: Task) => `Reminder ${reminderText(t.remindBefore).toLowerCase()}`;

/** A task that is not there yet: everything that will be stored. */
const newTaskCard = (t: Task, today: string): Card => ({
  icon: icons.tasks,
  title: t.title,
  detail: [
    whenText(t, today),
    categoryOf(t.category).name,
    ...(t.remindBefore === null ? [] : [reminderPart(t)]),
    ...(t.tickOnWorkout ? ['Ticks after a workout'] : []),
  ].join(' · '),
});

/** One task, or what an edit makes of it. */
function taskCard(before: Task, today: string, after = before): Card {
  const change = (text: (t: Task) => string) => (text(before) === text(after) ? [] : [arrow(text(before), text(after))]);
  return {
    icon: icons.tasks,
    title: arrow(before.title, after.title),
    detail: [
      arrow(whenText(before, today), whenText(after, today)),
      ...change((t) => categoryOf(t.category).name),
      ...change((t) => (t.remindBefore === null ? 'No reminder' : reminderPart(t))),
      ...change((t) => (t.tickOnWorkout ? 'Ticks after a workout' : 'Does not tick after a workout')),
    ].join(' · '),
  };
}

/** A task as it stands on one day. */
const onDay = (task: Task, localDate: string): Task => ({ ...task, localDate, repeatDays: null });

export function taskTools(source: TaskSourceData): ModuleTool[] {
  const { state, xp, context, actions, remindersOff, askReminders } = source;
  const today = () => {
    const { now, timeZone } = context();
    return localDateString(now, timeZone);
  };

  /** Days before this are not loaded, and the Tasks screen does not open them. */
  const tooOld = (date: string) => date < addDays(today(), -HISTORY_DAYS);

  /** The day, the task and everything that happened to it, to tell whether a card still holds. */
  const snapshot = (id: string) => {
    const loaded = state();
    const task = loaded?.tasks.find((t) => t.id === id);
    const days = loaded?.days.filter((d) => d.taskId === id).sort((a, b) => a.localDate.localeCompare(b.localDate));
    return task && JSON.stringify([today(), taskWrite(task, '', null).row, days?.map((d) => dayWrite(d, '').row)]);
  };

  /** `reminds`: a reminder was set, so notifications are asked for, as the form does. */
  const finish = (result: ActionResult<Change>, card: Card, data: object, reminds = false): Done => {
    if (!result.ok) return result;
    // It was already so; its Undo would be refused.
    if (result.writes.length === 0) return { ok: true, card, data, undo: null };
    // This is now the latest action, so an Undo on the Tasks screen could no longer be used.
    clearNotice();
    return {
      ok: true,
      card,
      // The next request leaves before the phone's question is answered.
      data: reminds && remindersOff ? { ...data, warning: REMINDERS_OFF } : data,
      ...(reminds && { warning: askReminders().then((allowed) => (allowed ? null : REMINDERS_OFF)) }),
      undo: () => {
        const undone = actions.undo(result);
        if (!undone.ok) return undone;
        clearNotice();
        return { ok: true };
      },
    };
  };

  type Plan = {
    /** The action, tried on what is loaded. */
    attempt: (state: TaskState, ctx: ActionContext) => ActionResult<Change>;
    act: () => ActionResult<Change>;
    question: string;
    confirm: string;
    destructive?: boolean;
    kind?: 'run' | 'ask';
    card: (change: Change) => Card;
    /** The card once it is done. The same one when left out. */
    doneCard?: (change: Change) => Card;
    data: (change: Change) => object;
    reminds?: boolean;
    nothing?: string;
  };

  /** A write on a task that exists. */
  const change = (id: string, planOf: (task: Task) => Plan | { problem: string }): Prepared => {
    const loaded = state();
    if (!loaded) return refuse(LOADING);
    const task = loaded.tasks.find((t) => t.id === id);
    if (!task) return refuse(GONE);
    const plan = planOf(task);
    if ('problem' in plan) return refuse(plan.problem);
    const tried = plan.attempt(loaded, context());
    if (!tried.ok) return refuse(tried.message);
    const { tasks, removed, days } = tried.value;
    const same = tasks.length === 1 && JSON.stringify(taskWrite(tasks[0], '', null)) === JSON.stringify(taskWrite(task, '', null));
    if (removed.length === 0 && days.length === 0 && (tasks.length === 0 || same)) return refuse(plan.nothing ?? NO_CHANGE);
    const shown = snapshot(id);
    return {
      kind: plan.kind ?? 'ask',
      question: plan.question,
      card: plan.card(tried.value),
      confirm: plan.confirm,
      destructive: plan.destructive ?? false,
      run: () => {
        if (snapshot(id) !== shown) return { ok: false, message: CHANGED };
        const result = plan.act();
        if (!result.ok) return result;
        return finish(result, (plan.doneCard ?? plan.card)(result.value), plan.data(result.value), plan.reminds);
      },
    };
  };

  const changed = ({ tasks }: Change) => tasks[tasks.length - 1];

  return [
    defineTool<Fields & { title: string }>(
      'add_task',
      'Adds a task. Without a date it is for today, without a category it is general.',
      fields,
      ['title'],
      (args) => {
        if (!state()) return refuse(LOADING);
        const input = { ...changesOf(args), title: args.title, category: args.category ?? 'general' };
        const tried = createTask(input, context());
        if (!tried.ok) return refuse(tried.message);
        const task = changed(tried.value);
        return {
          kind: 'run',
          question: 'Add this task?',
          card: newTaskCard(task, today()),
          confirm: 'Add task',
          destructive: false,
          run: () => {
            // The day that was shown, also after midnight.
            const result = actions.createTask({ ...input, localDate: task.localDate }, 'assistant');
            if (!result.ok) return result;
            const added = changed(result.value);
            return finish(result, newTaskCard(added, today()), taskData(added), added.remindBefore !== null);
          },
        };
      },
    ),
    defineTool<{ id: string; date?: string }>(
      'complete_task',
      'Ticks a task on a day, today when none is given.',
      { id: idArg, date: dateArg },
      ['id'],
      ({ id, date = today() }) =>
        change(id, (task) => {
          if (tooOld(date)) return { problem: TOO_OLD };
          return {
            kind: date < today() ? 'ask' : 'run',
            attempt: (s, ctx) => completeTask(s, id, date, ctx),
            act: () => actions.completeTask(id, date),
            question: 'Tick this task?',
            confirm: 'Tick task',
            card: () => taskCard(onDay(task, date), today()),
            data: () => ({ id, date, status: 'done' }),
            nothing: 'It is ticked already.',
          };
        }),
    ),
    defineTool<{ id: string; date?: string }>(
      'reopen_task',
      'Takes back the tick of a task on a day, today when none is given.',
      { id: idArg, date: dateArg },
      ['id'],
      ({ id, date = today() }) =>
        change(id, (task) => ({
          attempt: (s, ctx) => reopenTask(s, id, date, ctx),
          act: () => actions.reopenTask(id, date),
          question: 'Untick this task?',
          confirm: 'Untick task',
          card: () => taskCard(onDay(task, date), today()),
          data: () => ({ id, date, status: 'open' }),
          nothing: 'It is not ticked on that day.',
        })),
    ),
    defineTool<Fields & { id: string }>(
      'edit_task',
      'Changes the given fields of a task. A new repeat or first day of a repeating task keeps its past days.',
      { id: idArg, ...fields },
      ['id'],
      ({ id, ...args }) =>
        change(id, (task) => ({
          attempt: (s, ctx) => editTask(s, id, changesOf(args), ctx),
          act: () => actions.editTask(id, changesOf(args), 'assistant'),
          question: task.repeatDays === null ? 'Change this task?' : 'Change this repeating task?',
          confirm: 'Change task',
          card: (c) => taskCard(task, today(), changed(c)),
          doneCard: (c) => taskCard(changed(c), today()),
          data: (c) => taskData(changed(c)),
          reminds: args.remindBefore != null,
        })),
    ),
    defineTool<{ id: string; date?: string; toDate: string; toTime?: string | null }>(
      'move_task',
      'Moves a task to today or a later day. For a repeating task, give the missed day that is moved. Without a time it keeps its own.',
      { id: idArg, date: { ...dateArg, description: 'The day it is on now.' }, toDate: dateArg, toTime: timeArg },
      ['id', 'toDate'],
      ({ id, date, toDate, toTime }) =>
        change(id, (task) => {
          if (date === undefined && task.repeatDays !== null) return { problem: 'Say which missed day of the repeating task is moved.' };
          const from = date ?? task.localDate;
          if (tooOld(from)) return { problem: TOO_OLD };
          const to = { localDate: toDate, timeMinutes: toTime === undefined ? task.timeMinutes : minutesOf(toTime) };
          return {
            attempt: (s, ctx) => moveTask(s, id, from, to, ctx),
            act: () => actions.moveTask(id, from, to, 'assistant'),
            question: 'Move this task?',
            confirm: 'Move task',
            card: (c) => taskCard(onDay(task, from), today(), changed(c)),
            doneCard: (c) => taskCard(changed(c), today()),
            data: (c) => taskData(changed(c)),
          };
        }),
    ),
    defineTool<{ id: string }>('skip_task', 'Skips the missed days of a task.', { id: idArg }, ['id'], ({ id }) =>
      change(id, (task) => {
        const missed = missedTasks([task], state()?.days ?? [], today())[0];
        if (!missed) return { problem: 'It has no missed days.' };
        return {
          attempt: (s, ctx) => skipTask(s, id, ctx),
          act: () => actions.skipTask(id),
          question: missed.times > 1 ? 'Skip these missed days?' : 'Skip this missed day?',
          confirm: 'Skip',
          card: () => ({ icon: icons.tasks, title: task.title, detail: missedText(missed, today()) }),
          data: (c) => ({ id, skipped: c.days.map((d) => d.localDate) }),
        };
      }),
    ),
    defineTool<{ id: string }>(
      'delete_task',
      'Deletes a task. A repeating task loses its coming days and keeps its past ones.',
      { id: idArg },
      ['id'],
      ({ id }) =>
        change(id, (task) => {
          const series = task.repeatDays !== null;
          const card = taskCard(task, today());
          return {
            attempt: (s, ctx) => deleteTask(s, id, ctx),
            act: () => actions.deleteTask(id),
            question: series ? 'Delete this repeating task?' : 'Delete this task?',
            confirm: 'Delete task',
            destructive: true,
            card: () => (series ? { ...card, detail: `${card.detail} · Past days keep their results` } : card),
            data: () => ({ deleted: id }),
          };
        }),
    ),
    defineTool<{ from?: string; to?: string }>(
      'get_agenda',
      `The tasks of each day, today when no days are given, at most ${MAX_DAYS} days and ${MAX_ROWS} rows, and what was missed lately.`,
      { from: dateArg, to: dateArg },
      [],
      ({ from = today(), to = from }) => {
        const loaded = state();
        if (!loaded) return refuse(LOADING);
        const now = today();
        if (to < from) return refuse('The last day is before the first.');
        if (tooOld(from)) return refuse(TOO_OLD);
        if (to >= addDays(from, MAX_DAYS)) return refuse(`Ask for at most ${MAX_DAYS} days at a time.`);
        const { days, missed } = getAgenda(loaded, { from, to, today: now });
        const all = days.flatMap((d) => d.occurrences);
        const tasks = all.slice(0, MAX_ROWS).map((o) => occurrenceData(o, now));
        return {
          kind: 'read',
          data: {
            tasks,
            found: all.length,
            missed: missed
              .slice(0, MAX_ROWS - tasks.length)
              .map(({ task, localDate, times }) => ({ id: task.id, title: task.title, latestDate: localDate, times })),
            missedFound: missed.length,
          },
        };
      },
    ),
    defineTool<{ text?: string; category?: string; from?: string; to?: string }>(
      'list_tasks',
      `Tasks by first day, the latest ${MAX_ROWS}. All filters are optional; the dates keep tasks with a day between them.`,
      { text: { type: 'string', description: 'Part of the title.' }, category: categoryArg, from: dateArg, to: dateArg },
      [],
      (filter) => {
        const loaded = state();
        if (!loaded) return refuse(LOADING);
        const found = listTasks(loaded, filter);
        return { kind: 'read', data: { tasks: found.slice(-MAX_ROWS).map(taskData), found: found.length } };
      },
    ),
    defineTool<Record<string, never>>('get_progress', 'XP, level and day streak.', {}, [], () => {
      const [loaded, total] = [state(), xp()];
      if (!loaded || total === undefined) return refuse(LOADING);
      const { level, streak } = getProgress(loaded, { xp: total, today: today() });
      return { kind: 'read', data: { xp: total, level: level.name, nextLevelAt: level.next, streak } };
    }),
  ];
}
