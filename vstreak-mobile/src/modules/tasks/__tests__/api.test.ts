import type { ActionResult } from '@/core/actions';
import type { WriteRequest } from '@/core/offline/writes';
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
  type TaskState,
} from '@/modules/tasks/api';
import { day, task } from '@/modules/tasks/fixtures';
import { changeOf } from '@/modules/tasks/mappers';
import { missedTasks } from '@/modules/tasks/missed';
import { marksFor, occurrencesOn } from '@/modules/tasks/occurrences';
import { applyChange, countedXp } from '@/modules/tasks/state';

// 00:30 on Monday 28 December in Singapore.
const NOW = new Date('2026-12-27T16:30:00Z');
const TODAY = '2026-12-28';
const YESTERDAY = '2026-12-27';
const TOMORROW = '2026-12-29';

let ids = 0;
const ctx: ActionContext = { userId: 'u1', now: NOW, timeZone: 'Asia/Singapore', source: 'manual', newId: () => `new${++ids}` };
beforeEach(() => (ids = 0));

const state = (extra: Partial<TaskState> = {}): TaskState => ({ tasks: [], days: [], wonDays: [], ...extra });
const daily = (id: string, extra = {}) => task(id, { localDate: '2026-12-25', repeatDays: 127, ...extra });

function ok(result: ActionResult<Change>) {
  if (!result.ok) throw new Error(result.message);
  return result;
}
const after = (before: TaskState, result: ActionResult<Change>) => applyChange(before, ok(result).value);
const undone = (before: TaskState, result: ActionResult<Change>) => applyChange(after(before, result), changeOf(ok(result).undo));
const refusal = (result: ActionResult<Change>) => (result.ok ? null : result.message);

const rows = (writes: WriteRequest[], table: string) => writes.filter((w) => w.table === table).map((w) => w.row);
const events = (result: ActionResult<Change>) => rows(ok(result).writes, 'xp_events').map((r) => r.ref_id);
const statusOf = (s: TaskState, taskId: string, localDate: string) =>
  s.days.find((d) => d.taskId === taskId && d.localDate === localDate)?.status;
const dueToday = (s: TaskState) => occurrencesOn(TODAY, s.tasks, s.days).map((o) => [o.task.id, o.status]);

/** What a screen shows and what counts, for comparing before an action and after its undo. */
function seen(s: TaskState) {
  const dates = ['2026-12-25', '2026-12-26', YESTERDAY, TODAY, TOMORROW, '2026-12-30', '2027-01-01'];
  return {
    occurrences: dates.map((date) =>
      occurrencesOn(date, s.tasks, s.days)
        .map((o) => ({ ...o.task, on: date, done: o.status === 'done', skipped: o.status === 'skipped' })),
    ),
    marks: marksFor(dates, s.tasks, s.days, TODAY),
    missed: missedTasks(s.tasks, s.days, TODAY),
    ...getProgress(s, { xp: countedXp(s), today: TODAY }),
  };
}

describe('creating', () => {
  test('a task is added for today with its owner, and undone by deleting it', () => {
    const result = ok(createTask({ title: '  Read  ', category: 'study' }, ctx));
    expect(result.value.tasks).toEqual([task('new1', { title: 'Read', category: 'study' })]);
    expect(result.writes).toEqual([
      {
        table: 'tasks',
        row: {
          id: 'new1',
          user_id: 'u1',
          title: 'Read',
          category: 'study',
          local_date: TODAY,
          time_minutes: null,
          repeat_days: null,
          repeat_until: null,
          remind_before: null,
          tick_on_workout: false,
          source: 'manual',
          deleted_at: null,
        },
      },
    ]);
    expect(rows(result.undo, 'tasks')).toEqual([expect.objectContaining({ id: 'new1', deleted_at: NOW.toISOString() })]);
    expect(undone(state(), result).tasks).toEqual([]);
  });

  test('a long title is cut by characters', () => {
    const result = ok(createTask({ title: '💪'.repeat(121), category: 'general' }, ctx));
    expect(result.value.tasks[0].title).toBe('💪'.repeat(120));
  });

  test.each([
    ['no title', { title: '  ' }, 'Enter a title.'],
    ['an unknown category', { category: 'garden' }, 'Choose a category.'],
    ['a past day', { localDate: YESTERDAY }, 'Choose today or a later day.'],
    ['a day that does not exist', { localDate: '2027-02-30' }, 'Choose today or a later day.'],
    ['a time past midnight', { timeMinutes: 1440 }, 'Choose a time.'],
    ['no weekday', { repeatDays: 0 }, 'Choose the days it repeats on.'],
    ['a reminder without a time', { remindBefore: 10 }, 'Set a time to be reminded.'],
    ['a reminder too early', { timeMinutes: 60, remindBefore: 1441 }, 'Choose a reminder.'],
  ])('%s is refused', (_, extra, message) => {
    expect(createTask({ title: 'a', category: 'general', ...extra }, ctx)).toEqual({ ok: false, message });
  });
});

describe('ticking', () => {
  const two = state({ tasks: [task('a'), task('b')] });

  test('a tick stores the day and earns +10, and the last one of today +50', () => {
    const first = ok(completeTask(two, 'a', TODAY, ctx));
    expect(rows(first.writes, 'task_days')).toEqual([
      { task_id: 'a', local_date: TODAY, user_id: 'u1', status: 'done', done_at: NOW.toISOString() },
    ]);
    expect(first.writes[0].onConflict).toBe('task_id,local_date');
    expect(events(first)).toEqual([`a:${TODAY}`]);
    const last = completeTask(after(two, first), 'b', TODAY, ctx);
    expect(events(last)).toEqual([`b:${TODAY}`, TODAY]);
    expect(countedXp(after(after(two, first), last))).toBe(70);
  });

  test('a late tick earns +10 only', () => {
    const s = state({ tasks: [task('a', { localDate: YESTERDAY })] });
    expect(events(completeTask(s, 'a', YESTERDAY, ctx))).toEqual([`a:${YESTERDAY}`]);
  });

  test('ticking what is done, and unticking what is not, writes nothing', () => {
    const done = after(two, completeTask(two, 'a', TODAY, ctx));
    expect(ok(completeTask(done, 'a', TODAY, ctx))).toMatchObject({ writes: [], undo: [] });
    expect(ok(reopenTask(two, 'a', TODAY, ctx))).toMatchObject({ writes: [], undo: [] });
  });

  test('a later day, a day the task is not on, and a task that is gone are refused', () => {
    const s = state({ tasks: [task('a', { localDate: TOMORROW })] });
    expect(refusal(completeTask(s, 'a', TOMORROW, ctx))).toBe('A task of a later day cannot be ticked.');
    expect(refusal(completeTask(s, 'a', TODAY, ctx))).toBe('That task is not on this day.');
    expect(refusal(completeTask(s, 'z', TODAY, ctx))).toBe('That task is no longer there.');
  });

  test('undo of a tick clears the day, so a +50 that counted before still counts', () => {
    // Won, then a task was added and ticked.
    const won = state({ tasks: [task('a'), task('b')], days: [day('a', TODAY, 'done')], wonDays: [TODAY] });
    const tick = completeTask(won, 'b', TODAY, ctx);
    const back = undone(won, tick);
    expect(statusOf(back, 'b', TODAY)).toBe('none');
    expect(countedXp(back)).toBe(countedXp(won));
    expect(countedXp(back)).toBe(60);
  });

  test('undo of the tick that earned the +50 leaves it unticked, so the +50 stops counting', () => {
    const tick = completeTask(state({ tasks: [task('a')] }), 'a', TODAY, ctx);
    const back = undone(state({ tasks: [task('a')] }), tick);
    expect(statusOf(back, 'a', TODAY)).toBe('open');
    expect(countedXp(back)).toBe(0);
  });

  test('a day that was cleared counts as never stored when the winning tick is undone', () => {
    const s = state({ tasks: [task('a'), task('b')], days: [day('a', TODAY, 'none'), day('b', TODAY, 'done')] });
    const back = undone(s, completeTask(s, 'a', TODAY, ctx));
    expect(statusOf(back, 'a', TODAY)).toBe('open');
    expect(countedXp(back)).toBe(10);
  });

  test('an explicit untick writes open, and its undo keeps the time it was done', () => {
    const done = state({ tasks: [task('a')], days: [day('a', TODAY, 'done')], wonDays: [TODAY] });
    const untick = ok(reopenTask(done, 'a', TODAY, ctx));
    expect(rows(untick.writes, 'task_days')).toEqual([expect.objectContaining({ status: 'open', done_at: null })]);
    expect(countedXp(after(done, untick))).toBe(0);
    expect(rows(untick.undo, 'task_days')).toEqual([expect.objectContaining({ done_at: day('a', TODAY, 'done').doneAt })]);
  });
});

describe('the +50 of a won day still counts', () => {
  const won = state({ tasks: [task('a')], days: [day('a', TODAY, 'done')], wonDays: [TODAY] });

  test('after a task is added, ticked and undone', () => {
    const added = after(won, createTask({ title: 'b', category: 'general' }, ctx));
    expect(countedXp(added)).toBe(60);
    expect(countedXp(undone(added, completeTask(added, 'new1', TODAY, ctx)))).toBe(60);
  });

  test('after a task is unticked and moved to tomorrow before the day is finished', () => {
    const s = state({ tasks: [task('a'), task('b')], days: [day('a', TODAY, 'done')] });
    const ticked = after(s, completeTask(s, 'b', TODAY, ctx));
    const unticked = after(ticked, reopenTask(ticked, 'b', TODAY, ctx));
    const moved = after(unticked, moveTask(unticked, 'b', TODAY, { localDate: TOMORROW, timeMinutes: null }, ctx));
    expect(statusOf(moved, 'b', TODAY)).toBe('none');
    expect(countedXp(moved)).toBe(60);
  });

  test("after today's part of a series is unticked and the series deleted", () => {
    const s = state({ tasks: [daily('a')], days: [day('a', TODAY, 'open')], wonDays: [TODAY] });
    const gone = after(s, deleteTask(s, 'a', ctx));
    expect(statusOf(gone, 'a', TODAY)).toBe('none');
    expect(countedXp(gone)).toBe(50);
  });
});

describe('editing', () => {
  const running = state({ tasks: [daily('a')], days: [day('a', YESTERDAY, 'done')] });

  test('title, category, time and reminder change in place', () => {
    const next = after(running, editTask(running, 'a', { title: 'Run', category: 'fitness', timeMinutes: 420, remindBefore: 10 }, ctx));
    expect(next.tasks).toEqual([daily('a', { title: 'Run', category: 'fitness', timeMinutes: 420, remindBefore: 10 })]);
  });

  test('removing the time removes the reminder', () => {
    const s = state({ tasks: [task('a', { timeMinutes: 420, remindBefore: 10 })] });
    expect(after(s, editTask(s, 'a', { timeMinutes: null }, ctx)).tasks[0].remindBefore).toBeNull();
  });

  test('only what changes is checked', () => {
    const s = state({ tasks: [task('a', { localDate: YESTERDAY, category: 'retired' })] });
    expect(ok(editTask(s, 'a', { title: 'Still here' }, ctx)).value.days).toEqual([]);
  });

  test('a new repeat ends the series yesterday and starts another today', () => {
    const next = after(running, editTask(running, 'a', { repeatDays: 1 }, ctx));
    expect(next.tasks).toEqual([
      daily('a', { repeatUntil: YESTERDAY }),
      daily('new1', { title: 'a', localDate: TODAY, repeatDays: 1 }),
    ]);
  });

  test('after today was ticked the new one starts tomorrow, so today cannot earn twice', () => {
    const ticked = after(running, completeTask(running, 'a', TODAY, ctx));
    const next = after(ticked, editTask(ticked, 'a', { repeatDays: 3 }, ctx));
    expect(next.tasks.map((t) => [t.id, t.localDate, t.repeatUntil])).toEqual([
      ['a', '2026-12-25', TODAY],
      ['new3', TOMORROW, null],
    ]);
    expect(dueToday(next)).toEqual([['a', 'done']]);
  });

  test('an unticked day that is cut off is cleared', () => {
    const s = state({ tasks: [daily('a')], days: [day('a', TODAY, 'open')] });
    expect(statusOf(after(s, editTask(s, 'a', { repeatDays: 2 }, ctx)), 'a', TODAY)).toBe('none');
  });

  test('a series that has not run yet is changed in place', () => {
    const s = state({ tasks: [daily('a', { localDate: TODAY })], days: [day('a', TODAY, 'open')] });
    const next = after(s, editTask(s, 'a', { repeatDays: 2 }, ctx));
    expect(next.tasks).toEqual([daily('a', { localDate: TODAY, repeatDays: 2 })]);
    expect(statusOf(next, 'a', TODAY)).toBe('none');
  });

  test('a series can become a single task from today', () => {
    const next = after(running, editTask(running, 'a', { repeatDays: null }, ctx));
    expect(next.tasks).toEqual([daily('a', { repeatUntil: YESTERDAY }), task('new1', { title: 'a' })]);
  });

  test('a single task of a later day becomes a series in place', () => {
    const s = state({ tasks: [task('a', { localDate: TOMORROW })] });
    expect(after(s, editTask(s, 'a', { repeatDays: 127 }, ctx)).tasks).toEqual([daily('a', { localDate: TOMORROW })]);
  });

  test('a past single task keeps its day, and the series starts today', () => {
    const s = state({ tasks: [task('a', { localDate: YESTERDAY })], days: [day('a', YESTERDAY, 'done')] });
    const next = after(s, editTask(s, 'a', { repeatDays: 127 }, ctx));
    expect(next.tasks).toEqual([task('a', { localDate: YESTERDAY }), daily('new1', { title: 'a', localDate: TODAY })]);
  });

  test("today's ticked task made to repeat on other days keeps today, and repeats from tomorrow", () => {
    const s = state({ tasks: [task('a')], days: [day('a', TODAY, 'done')] });
    const next = after(s, editTask(s, 'a', { repeatDays: 2 }, ctx));
    expect(next.tasks.map((t) => [t.id, t.localDate, t.repeatDays])).toEqual([
      ['a', TODAY, null],
      ['new1', TOMORROW, 2],
    ]);
  });

  test('a new day for a missed single task follows the rules of Move', () => {
    const s = state({ tasks: [task('a', { localDate: YESTERDAY })] });
    const next = after(s, editTask(s, 'a', { localDate: TOMORROW }, ctx));
    expect(next.tasks[0].localDate).toBe(TOMORROW);
    expect(statusOf(next, 'a', YESTERDAY)).toBe('moved');
  });

  test('a past day cannot be chosen, and a done task cannot get another day', () => {
    const s = state({ tasks: [task('a')], days: [day('a', TODAY, 'done')] });
    expect(refusal(editTask(s, 'a', { localDate: YESTERDAY }, ctx))).toBe('Choose today or a later day.');
    expect(refusal(editTask(s, 'a', { localDate: TOMORROW }, ctx))).toBe('Untick it before moving it.');
  });
});

describe('moving', () => {
  const to = { localDate: TOMORROW, timeMinutes: 600 };

  test('a task that is not missed simply gets the new day', () => {
    const s = state({ tasks: [task('a')] });
    const next = after(s, moveTask(s, 'a', TODAY, to, ctx));
    expect(next.tasks).toEqual([task('a', { localDate: TOMORROW, timeMinutes: 600 })]);
    expect(next.days).toEqual([]);
  });

  test('a missed single task leaves a record on the old day', () => {
    const s = state({ tasks: [task('a', { localDate: YESTERDAY })] });
    const next = after(s, moveTask(s, 'a', YESTERDAY, to, ctx));
    expect(statusOf(next, 'a', YESTERDAY)).toBe('moved');
    expect(missedTasks(next.tasks, next.days, TODAY)).toEqual([]);
  });

  test('a missed series keeps going: one copy, the latest day moved, the older ones skipped', () => {
    const s = state({ tasks: [daily('a')] });
    const next = after(s, moveTask(s, 'a', YESTERDAY, to, ctx));
    expect(next.tasks).toEqual([daily('a'), task('new1', { title: 'a', localDate: TOMORROW, timeMinutes: 600 })]);
    expect(['2026-12-25', '2026-12-26', YESTERDAY].map((d) => statusOf(next, 'a', d))).toEqual(['skipped', 'skipped', 'moved']);
  });

  test('a day of a series that has not passed, and a done day, cannot be moved', () => {
    const s = state({ tasks: [daily('a')], days: [day('a', YESTERDAY, 'done')] });
    expect(refusal(moveTask(s, 'a', TODAY, to, ctx))).toBe('Edit the series to change a day that has not passed.');
    expect(refusal(moveTask(s, 'a', YESTERDAY, to, ctx))).toBe('Untick it before moving it.');
    expect(refusal(moveTask(s, 'a', '2026-12-26', { ...to, localDate: YESTERDAY }, ctx))).toBe('Choose today or a later day.');
  });
});

describe('skipping and deleting', () => {
  test('skip clears the whole missed row', () => {
    const s = state({ tasks: [daily('a')], days: [day('a', YESTERDAY, 'open')] });
    const next = after(s, skipTask(s, 'a', ctx));
    expect(missedTasks(next.tasks, next.days, TODAY)).toEqual([]);
    expect(next.days.map((d) => d.status)).toEqual(['skipped', 'skipped', 'skipped']);
    expect(ok(skipTask(next, 'a', ctx)).writes).toEqual([]);
  });

  test('a single task is deleted', () => {
    const s = state({ tasks: [task('a')] });
    const result = ok(deleteTask(s, 'a', ctx));
    expect(rows(result.writes, 'tasks')).toEqual([expect.objectContaining({ deleted_at: NOW.toISOString(), user_id: 'u1' })]);
    expect(after(s, result).tasks).toEqual([]);
  });

  test('a series ends yesterday and leaves nothing in Missed', () => {
    const s = state({ tasks: [daily('a')] });
    const next = after(s, deleteTask(s, 'a', ctx));
    expect(next.tasks).toEqual([daily('a', { repeatUntil: YESTERDAY })]);
    expect(missedTasks(next.tasks, next.days, TODAY)).toEqual([]);
  });

  test('a series ticked today ends today, so today cannot earn twice', () => {
    const s = state({ tasks: [daily('a', { localDate: TODAY })], days: [day('a', TODAY, 'done')] });
    const next = after(s, deleteTask(s, 'a', ctx));
    expect(next.tasks).toEqual([daily('a', { localDate: TODAY, repeatUntil: TODAY })]);
    expect(dueToday(next)).toEqual([['a', 'done']]);
  });

  test('a series with nothing done that starts today is deleted', () => {
    const s = state({ tasks: [daily('a', { localDate: TODAY })] });
    expect(after(s, deleteTask(s, 'a', ctx)).tasks).toEqual([]);
  });

  test('a series that has already ended is not extended', () => {
    const s = state({ tasks: [daily('a', { repeatUntil: '2026-12-26' })] });
    expect(rows(ok(deleteTask(s, 'a', ctx)).writes, 'tasks')).toEqual([]);
  });
});

describe('undo restores what is shown and what counts', () => {
  const base = state({
    tasks: [task('t', { timeMinutes: 60 }), daily('s'), task('old', { localDate: YESTERDAY })],
    days: [day('s', YESTERDAY, 'open'), day('s', '2026-12-26', 'done'), day('s', TODAY, 'open')],
    wonDays: ['2026-12-26', YESTERDAY],
  });
  const done = state({ ...base, days: [day('t', TODAY, 'done'), day('s', TODAY, 'done')], wonDays: [TODAY] });
  const to = { localDate: TOMORROW, timeMinutes: null };

  test.each<[string, TaskState, (s: TaskState) => ActionResult<Change>]>([
    ['create', base, () => createTask({ title: 'n', category: 'work' }, ctx)],
    ['complete', base, (s) => completeTask(s, 't', TODAY, ctx)],
    ['complete late', base, (s) => completeTask(s, 'old', YESTERDAY, ctx)],
    ['reopen', done, (s) => reopenTask(s, 't', TODAY, ctx)],
    ['edit in place', base, (s) => editTask(s, 't', { title: 'x', timeMinutes: null }, ctx)],
    ['edit a series', base, (s) => editTask(s, 's', { repeatDays: 2 }, ctx)],
    ['edit a ticked series', done, (s) => editTask(s, 's', { repeatDays: null }, ctx)],
    ['make a past task repeat', base, (s) => editTask(s, 'old', { repeatDays: 127 }, ctx)],
    ['move', base, (s) => moveTask(s, 't', TODAY, to, ctx)],
    ['move a missed task', base, (s) => moveTask(s, 'old', YESTERDAY, to, ctx)],
    ['move a missed series', base, (s) => moveTask(s, 's', YESTERDAY, to, ctx)],
    ['skip', base, (s) => skipTask(s, 's', ctx)],
    ['delete a task', done, (s) => deleteTask(s, 't', ctx)],
    ['delete a series', base, (s) => deleteTask(s, 's', ctx)],
    ['delete a ticked series', done, (s) => deleteTask(s, 's', ctx)],
  ])('%s', (_, before, act) => {
    const result = act(before);
    expect(ok(result).writes.length).toBeGreaterThan(0);
    expect(seen(undone(before, result))).toEqual(seen(before));
  });
});

test('tasks are written before their days, and days before the XP', () => {
  const s = state({ tasks: [daily('a')] });
  const tables = ok(moveTask(s, 'a', YESTERDAY, { localDate: TODAY, timeMinutes: null }, ctx)).writes.map((w) => w.table);
  expect(tables).toEqual(['tasks', 'task_days', 'task_days', 'task_days']);
  expect(ok(completeTask(s, 'a', TODAY, ctx)).writes.map((w) => w.table)).toEqual(['task_days', 'xp_events', 'xp_events']);
});

describe('reading', () => {
  const s = state({
    tasks: [
      task('a', { title: 'Buy milk', localDate: '2026-12-26' }),
      daily('b', { title: 'Gym', category: 'fitness' }),
      task('c', { title: 'Milk the deadline', localDate: '2027-01-05' }),
      daily('d', { title: 'Ended', repeatUntil: '2026-12-26' }),
    ],
    wonDays: [],
  });

  test('the agenda has each day with its occurrences, and what was missed', () => {
    const agenda = getAgenda(s, { from: TODAY, to: TOMORROW, today: TODAY });
    expect(agenda.days.map((d) => [d.date, d.occurrences.map((o) => o.task.id)])).toEqual([
      [TODAY, ['b']],
      [TOMORROW, ['b']],
    ]);
    expect(agenda.missed.map((m) => m.task.id)).toEqual(['b', 'a', 'd']);
  });

  test('tasks are found by text, category and dates', () => {
    const found = (filter: Parameters<typeof listTasks>[1]) => listTasks(s, filter).map((t) => t.id);
    expect(found({})).toEqual(['d', 'b', 'a', 'c']);
    expect(found({ text: ' MILK ' })).toEqual(['a', 'c']);
    expect(found({ category: 'fitness' })).toEqual(['b']);
    expect(found({ from: TODAY })).toEqual(['b', 'c']);
    expect(found({ to: '2026-12-25' })).toEqual(['d', 'b']);
  });

  test('progress is the XP, its level and the streak', () => {
    expect(getProgress(state({ wonDays: [TODAY] }), { xp: 120, today: TODAY })).toEqual({
      xp: 120,
      level: { name: 'Grinder', from: 100, next: 250 },
      streak: 1,
    });
  });
});
