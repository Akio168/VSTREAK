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
      { task_id: 'a', local_date: TODAY, user_id: 'u1', status: 'done', done_at: NOW.toISOString(), dropped: false, missed: false },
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

  test('after a task of a later day is moved or deleted', () => {
    const s = state({ ...won, tasks: [task('a'), task('b', { localDate: TOMORROW })] });
    for (const act of [
      moveTask(s, 'b', TOMORROW, { localDate: '2026-12-30', timeMinutes: null }, ctx),
      deleteTask(s, 'b', ctx),
    ]) {
      expect(ok(act).value.days).toEqual([]);
      expect(countedXp(after(s, act))).toBe(60);
    }
  });

  test('after a done task is deleted', () => {
    expect(countedXp(after(won, deleteTask(won, 'a', ctx)))).toBe(60);
  });

  test('after only the time changes', () => {
    const s = state({ ...won, tasks: [task('a'), task('late')] });
    expect(countedXp(after(s, moveTask(s, 'late', TODAY, { localDate: TODAY, timeMinutes: 600 }, ctx)))).toBe(60);
  });
});

describe('a day that an unfinished task was moved away from, skipped on or deleted from', () => {
  type Act = (s: TaskState) => ActionResult<Change>;
  const later = { localDate: TOMORROW, timeMinutes: null };
  const tick = (id: string, date = TODAY): Act => (s) => completeTask(s, id, date, ctx);
  const untick = (id: string, date = TODAY): Act => (s) => reopenTask(s, id, date, ctx);
  const move = (id: string, from = TODAY, to = later): Act => (s) => moveTask(s, id, from, to, ctx);
  const remove = (id: string): Act => (s) => deleteTask(s, id, ctx);
  const edit = (id: string, changes: object): Act => (s) => editTask(s, id, changes, ctx);
  const run = (s: TaskState, ...acts: Act[]) => acts.reduce((now, act) => after(now, act(now)), s);
  const dayBonus = (s: TaskState) => countedXp(s) - 10 * s.days.filter((d) => d.status === 'done').length;
  const streak = (s: TaskState, today = TODAY) => getProgress(s, { xp: 0, today }).streak;

  const two = state({ tasks: [task('a'), task('b')] });
  const withSeries = state({ tasks: [task('a'), daily('b', { localDate: TODAY })] });
  const running = state({ tasks: [task('a'), daily('b')], days: [day('b', '2026-12-25', 'done'), day('b', '2026-12-26', 'done'), day('b', YESTERDAY, 'done')] });

  test.each<[string, TaskState, Act[]]>([
    ['tick A, move B', two, [tick('a'), move('b')]],
    ['move B, tick A', two, [move('b'), tick('a')]],
    ['tick A, change the day of B', two, [tick('a'), edit('b', { localDate: TOMORROW })]],
    ['tick A, delete B', two, [tick('a'), remove('b')]],
    ['delete B, tick A', two, [remove('b'), tick('a')]],
    ['win, untick, move', two, [tick('a'), tick('b'), untick('b'), move('b')]],
    ['win, untick, delete', two, [tick('a'), tick('b'), untick('b'), remove('b')]],
    ['win, untick, move, delete', two, [tick('a'), tick('b'), untick('b'), move('b'), remove('b')]],
    ['move B away and back, tick both', two, [move('b'), move('b', TOMORROW, { localDate: TODAY, timeMinutes: null }), tick('a'), tick('b')]],
    ['win, untick and delete a new series', withSeries, [tick('a'), tick('b'), untick('b'), remove('b')]],
    ['delete a running series, tick A', running, [remove('b'), tick('a')]],
    ['win, untick and delete a running series', running, [tick('a'), tick('b'), untick('b'), remove('b')]],
    ['repeat a running series on other days, tick A', running, [edit('b', { repeatDays: 2 }), tick('a')]],
    ['repeat a new series on other days, tick A', withSeries, [edit('b', { repeatDays: 2 }), tick('a')]],
    ['make B repeat on other days, tick A', two, [edit('b', { repeatDays: 2 }), tick('a')]],
  ])('earns no +50 and is neutral: %s', (_, before, acts) => {
    // The two days before were won, and tomorrow asks how today counts once it is over.
    const s = run({ ...before, wonDays: ['2026-12-26', YESTERDAY] }, ...acts);
    expect(dayBonus(s)).toBe(100);
    expect(streak(s)).toBe(2);
    expect(streak(s, TOMORROW)).toBe(2);
  });

  test('no +50 is written for it, and the +10 stays', () => {
    const moved = run(two, move('b'));
    expect(events(tick('a')(moved))).toEqual([`a:${TODAY}`]);
    expect(countedXp(run(moved, tick('a')))).toBe(10);
  });

  test.each<[string, Act]>([
    ['skip', (s) => skipTask(s, 'b', ctx)],
    ['move', move('b', YESTERDAY)],
    ['delete', remove('b')],
  ])('a won day that is unticked once it is over is broken, and stays so: %s', (_, act) => {
    const won = state({
      tasks: [task('a', { localDate: YESTERDAY }), task('b', { localDate: YESTERDAY })],
      days: [day('a', YESTERDAY, 'done'), day('b', YESTERDAY, 'done')],
      wonDays: ['2026-12-26', YESTERDAY],
    });
    const unticked = run(won, untick('b', YESTERDAY));
    expect(streak(unticked)).toBe(0);
    const s = run(unticked, act);
    expect(dayBonus(s)).toBe(50);
    expect(streak(s)).toBe(0);
    expect(streak(undone(unticked, act(unticked)))).toBe(0);
    expect(streak(run(undone(unticked, act(unticked)), tick('b', YESTERDAY)))).toBe(2);
  });

  describe('a task left undone on a day that another task was skipped from', () => {
    const MISSED = '2026-12-26';
    // Yesterday and the day before the missed one are won, so it would be 2 if the day were neutral.
    const base = state({
      tasks: [task('a', { localDate: MISSED }), task('b', { localDate: MISSED })],
      days: [day('a', MISSED, 'skipped')],
      wonDays: ['2026-12-25', YESTERDAY],
    });
    const to = { localDate: TODAY, timeMinutes: null };
    const acts: [string, (s: TaskState) => ActionResult<Change>][] = [
      ['ticked late', (s) => completeTask(s, 'b', MISSED, ctx)],
      ['moved', (s) => moveTask(s, 'b', MISSED, to, ctx)],
      ['skipped', (s) => skipTask(s, 'b', ctx)],
      ['deleted', (s) => deleteTask(s, 'b', ctx)],
    ];

    test.each(acts)('ends the streak, also when it is then %s, until that is undone', (_name, act) => {
      expect(streak(base)).toBe(1);
      const result = act(base);
      expect(streak(after(base, result))).toBe(1);
      expect(events(result)).not.toContain(MISSED);
      const back = undone(base, result);
      expect(streak(back)).toBe(1);
      expect(back.days.find((d) => d.taskId === 'a')).toMatchObject({ dropped: true, missed: false });
    });

    test('stays ended when the late tick is taken off again', () => {
      const ticked = after(base, completeTask(base, 'b', MISSED, ctx));
      expect(streak(after(ticked, reopenTask(ticked, 'b', MISSED, ctx)))).toBe(1);
    });

    test('a late tick of a day that nothing was dropped from writes only its own row', () => {
      const plain = state({ tasks: base.tasks });
      expect(rows(ok(completeTask(plain, 'b', MISSED, ctx)).writes, 'task_days')).toHaveLength(1);
    });
  });

  describe('a neutral day whose done task is unticked once the day is over', () => {
    const BEFORE = '2026-12-26';
    const onTheDay: ActionContext = { ...ctx, now: new Date('2026-12-27T04:00:00Z') };
    // A was moved away while its day was running. The day before was won, so a broken day gives 0.
    const base = state({
      tasks: [task('a'), task('b', { localDate: YESTERDAY }), task('c', { localDate: YESTERDAY })],
      days: [day('a', YESTERDAY, 'none', true), day('b', YESTERDAY, 'done'), day('c', YESTERDAY, 'done')],
      wonDays: [BEFORE],
    });
    const b = untick('b', YESTERDAY);
    const c = untick('c', YESTERDAY);
    const tickB = tick('b', YESTERDAY);
    const tickC = tick('c', YESTERDAY);

    test.each<[string, Act[]]>([
      ['untick', [b]],
      ['untick and tick', [b, tickB]],
      ['untick two, tick one', [b, c, tickB]],
      ['untick two, tick both', [b, c, tickB, tickC]],
      ['untick and tick twice', [b, tickB, b, tickB]],
      ['untick, then skip', [b, (s) => skipTask(s, 'b', ctx)]],
      ['untick, then move', [b, move('b', YESTERDAY)]],
      ['untick, then delete', [b, remove('b')]],
    ])('stays neutral: %s', (_, acts) => {
      expect(streak(base)).toBe(1);
      const s = run(base, ...acts);
      expect(streak(s)).toBe(1);
      expect(s.days.some((d) => d.missed)).toBe(false);
      expect(dayBonus(s)).toBe(50);
    });

    test('is put back by the undo of the untick, and of the tick after it', () => {
      expect(undone(base, b(base)).days).toEqual(base.days);
      const unticked = run(base, b);
      expect(streak(undone(unticked, tickB(unticked)))).toBe(1);
    });

    test.each<[string, Act[]]>([
      ['left so', []],
      ['ticked late', [tickB]],
      ['ticked, unticked and ticked late', [tickB, b, tickB]],
    ])('is broken when the untick was on the day itself: %s', (_, acts) => {
      const running = after(base, reopenTask(base, 'b', YESTERDAY, onTheDay));
      expect(streak(run(running, ...acts))).toBe(0);
    });

    test('is broken when another task was left undone', () => {
      const undoneC = { ...base, days: base.days.filter((d) => d.taskId !== 'c') };
      expect(streak(run(undoneC, b, tickB, tickC))).toBe(0);
    });
  });

  describe('a missed day still ends the streak', () => {
    const wonDays = ['2026-12-25', YESTERDAY];
    const single = state({ tasks: [task('b', { localDate: '2026-12-26' })], wonDays });
    const series = state({ tasks: [daily('b')], days: [day('b', '2026-12-25', 'done'), day('b', YESTERDAY, 'done')], wonDays });
    const skip: Act = (s) => skipTask(s, 'b', ctx);
    const missedDay = '2026-12-26';

    test.each<[string, TaskState, Act[]]>([
      ['skip', single, [skip]],
      ['move', single, [move('b', missedDay)]],
      ['move to today and tick', single, [move('b', missedDay, { localDate: TODAY, timeMinutes: null }), tick('b')]],
      ['move, then delete', single, [move('b', missedDay), remove('b')]],
      ['change the day', single, [edit('b', { localDate: TOMORROW })]],
      ['make it repeat', single, [edit('b', { repeatDays: 2 })]],
      ['delete', single, [remove('b')]],
      ['tick late', single, [tick('b', missedDay)]],
      ['tick late, then delete', single, [tick('b', missedDay), remove('b')]],
      ['skip, then tick late', single, [skip, tick('b', missedDay)]],
      ['skip, tick late, then delete', single, [skip, tick('b', missedDay), remove('b')]],
      ['tick and untick late, then delete', single, [tick('b', missedDay), untick('b', missedDay), remove('b')]],
      ['skip a series', series, [skip]],
      ['move a day of a series', series, [move('b', missedDay)]],
      ['repeat a series on other days', series, [edit('b', { repeatDays: 2 })]],
      ['stop repeating', series, [edit('b', { repeatDays: null })]],
      ['delete a series', series, [remove('b')]],
      ['skip, then delete a series', series, [skip, remove('b')]],
    ])('%s', (_, before, acts) => {
      // Counted up to yesterday, which was won. It would be 2 if the missed day no longer ended it.
      expect(streak(before, YESTERDAY)).toBe(1);
      expect(streak(run(before, ...acts), YESTERDAY)).toBe(1);
    });

    test.each<[string, TaskState, Act]>([
      ['skip', single, skip],
      ['move', single, move('b', missedDay)],
      ['delete', single, remove('b')],
      ['delete a series', series, remove('b')],
    ])('undoing the %s puts the day back as it was', (_, before, act) => {
      const back = undone(before, act(before));
      expect(back.days.some((d) => d.dropped || d.missed)).toBe(false);
      expect(seen(back)).toEqual(seen(before));
    });

    test('also when it is older than Missed looks back', () => {
      const old = state({ tasks: [task('b', { localDate: '2026-11-20' })], wonDays: ['2026-11-19', '2026-11-21'] });
      expect(streak(run(old, remove('b')), '2026-11-21')).toBe(1);
    });

    test('the older missed days that a series clears with the latest one', () => {
      const s = run(state({ tasks: [daily('b')], wonDays: ['2026-12-24'] }), move('b', YESTERDAY));
      expect(s.days.map((d) => d.missed)).toEqual([true, true, true]);
    });
  });

  test('a day that did not end the streak is not broken by clearing it late', () => {
    // The task was added after the day was won.
    const added = state({
      tasks: [task('a', { localDate: YESTERDAY }), task('b', { localDate: YESTERDAY })],
      days: [day('a', YESTERDAY, 'done')],
      wonDays: ['2026-12-26', YESTERDAY],
    });
    expect(streak(run(added, (now) => skipTask(now, 'b', ctx)))).toBe(1);
  });

  test.each<[string, Act]>([
    ['move', move('b')],
    ['delete', remove('b')],
  ])('undoing the %s lets the day be won again', (_, act) => {
    const before = run(two, tick('a'));
    const back = undone(before, act(before));
    expect(events(tick('b')(back))).toEqual([`b:${TODAY}`, TODAY]);
    expect(countedXp(run(back, tick('b')))).toBe(70);
  });

  test('undoing the delete after an untick leaves the day as unticked, and ticking makes the +50 count', () => {
    const before = run(two, tick('a'), tick('b'), untick('b'));
    const back = undone(before, remove('b')(before));
    expect(countedXp(back)).toBe(10);
    expect(countedXp(run(back, tick('b')))).toBe(70);
  });

  test('undoing a later tick does not clear it', () => {
    const back = run(two, move('b'), move('b', TOMORROW, { localDate: TODAY, timeMinutes: null }), tick('a'));
    const s = undone(back, tick('b')(back));
    expect(dayBonus(run(s, tick('b')))).toBe(0);
  });

  test('a series that goes on today under a new repeat drops nothing, but stays unticked', () => {
    const plain = run(running, edit('b', { repeatDays: 1 }), tick('a'));
    expect(plain.days.some((d) => d.dropped)).toBe(false);
    const won = run(running, tick('a'), tick('b'), untick('b'));
    const next = run(won, edit('b', { repeatDays: 1 }));
    expect(dayBonus(next)).toBe(0);
    const id = next.tasks.at(-1)!.id;
    expect(dayBonus(run(next, tick(id)))).toBe(50);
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
    expect(next.days).toEqual([day('a', TODAY, 'none', true)]);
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
