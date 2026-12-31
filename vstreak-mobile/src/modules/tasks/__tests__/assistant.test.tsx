import { act, render } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import type { Done, ModuleTools, Prepared } from '@/core/assistant/types';
import type { WriteRequest } from '@/core/offline/writes';
import { xpKeys } from '@/core/xp/events';
import { tasksAssistant } from '@/modules/tasks/assistant';
import { clearNotice } from '@/modules/tasks/components/notice';
import { day, task } from '@/modules/tasks/fixtures';
import { taskKeys } from '@/modules/tasks/keys';
import type { TaskState } from '@/modules/tasks/state';
import { flush, setup } from '@/modules/tasks/testing';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));
let mockProfile: { timezone: string } | undefined;
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: mockProfile }) }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));
jest.mock('@/modules/tasks/components/notice', () => ({ clearNotice: jest.fn() }));
let mockPermission: 'granted' | 'askable' | 'denied';
let mockAllows: boolean;
const mockAsk = jest.fn(async () => mockAllows);
jest.mock('@/core/reminders/reminders', () => ({
  reminders: { permission: async () => mockPermission, ask: () => mockAsk() },
}));

const TODAY = '2026-12-28';
const YESTERDAY = '2026-12-27';
const daily = task('daily', { title: 'Read', localDate: '2026-12-20', repeatDays: 127, timeMinutes: 1080 });
const essay = task('essay', { title: 'Essay', localDate: YESTERDAY });
const loaded: TaskState = {
  tasks: [task('a', { title: 'Email tutor' }), task('done'), essay, daily],
  days: [day('done', TODAY, 'done')],
  wonDays: [],
};

beforeEach(() => {
  jest.clearAllMocks();
  // Only the clock: the queue needs its timers. Monday 28 December in Singapore.
  jest.useFakeTimers({
    now: new Date('2026-12-28T04:00:00Z'),
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'queueMicrotask', 'nextTick'],
  });
  mockProfile = { timezone: 'Asia/Singapore' };
  onlineManager.setOnline(false);
  mockPermission = 'granted';
  mockAllows = true;
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.useRealTimers();
});

async function start({ state = loaded, xp = 200 }: { state?: TaskState | null; xp?: number | null } = {}) {
  const { client, wrapper } = setup();
  if (state) client.setQueryData(taskKeys.state('u1'), state);
  if (xp !== null) client.setQueryData(xpKeys.total('u1'), xp);
  let module!: ModuleTools;
  await render(
    <tasksAssistant.Tools>
      {(value) => {
        module = value;
        return null;
      }}
    </tasksAssistant.Tools>,
    { wrapper },
  );
  await act(flush);
  return {
    client,
    module: () => module,
    prepare: (name: string, args: unknown): Prepared => module.tools.find((t) => t.name === name)!.prepare(args),
    state: () => client.getQueryData<TaskState>(taskKeys.state('u1'))!,
    queued: () => client.getMutationCache().getAll().map((m) => m.state.variables as WriteRequest),
  };
}

const read = (p: Prepared) => (p.kind === 'read' ? p.data : p) as Record<string, unknown>;

async function carryOut(p: Prepared) {
  if (p.kind !== 'run' && p.kind !== 'ask') throw new Error(JSON.stringify(p));
  let done!: Done;
  await act(async () => {
    done = p.run();
    await flush();
  });
  return done;
}

async function undo(done: Done) {
  let result: unknown;
  await act(async () => {
    result = done.ok && done.undo?.();
    await flush();
  });
  return result;
}

test.each([
  ['add_task', { title: 'New' }, 'run', false],
  ['complete_task', { id: 'a' }, 'run', false],
  ['complete_task', { id: 'essay', date: YESTERDAY }, 'ask', false],
  ['reopen_task', { id: 'done' }, 'ask', false],
  ['edit_task', { id: 'a', title: 'Call tutor' }, 'ask', false],
  ['move_task', { id: 'essay', toDate: TODAY }, 'ask', false],
  ['skip_task', { id: 'daily' }, 'ask', false],
  ['delete_task', { id: 'a' }, 'ask', true],
])('%s %j is of kind %s', async (name, args, kind, destructive) => {
  const { prepare, queued } = await start();
  expect(prepare(name, args)).toMatchObject({ kind, destructive });
  expect(queued()).toEqual([]);
});

test.each(['get_agenda', 'list_tasks', 'get_progress'])('%s only reads', async (name) => {
  const { module, prepare } = await start();
  expect(prepare(name, {}).kind).toBe('read');
  expect(module().tools).toHaveLength(10);
});

test.each([
  ['add_task', {}],
  ['add_task', { title: '  ' }],
  ['add_task', { title: 'x', date: YESTERDAY }],
  ['add_task', { title: 'x', date: '2027-02-29' }],
  ['add_task', { title: 'x', time: '25:00' }],
  ['add_task', { title: 'x', category: 'fun' }],
  ['add_task', { title: 'x', remindBefore: 10 }],
  ['add_task', { title: 'x', repeat: [] }],
  ['add_task', { title: 'x', repeat: ['monday'] }],
  ['add_task', { title: 'x', source: 'manual' }],
  ['complete_task', { id: 'none' }],
  ['complete_task', { id: 'done' }],
  ['complete_task', { id: 'a', date: '2026-12-29' }],
  ['reopen_task', { id: 'a' }],
  ['edit_task', { id: 'a' }],
  ['edit_task', { id: 'a', title: 'Email tutor' }],
  ['move_task', { id: 'a', toDate: TODAY }],
  ['move_task', { id: 'essay', toDate: YESTERDAY }],
  ['move_task', { id: 'daily', toDate: TODAY }],
  ['move_task', { id: 'done', toDate: '2026-12-30' }],
  ['skip_task', { id: 'a' }],
  ['delete_task', { id: 'none' }],
  ['get_agenda', { from: TODAY, to: YESTERDAY }],
  ['get_agenda', { from: TODAY, to: '9999-12-31' }],
  ['get_agenda', { from: '2020-01-01' }],
  ['list_tasks', { category: 'fun' }],
])('%s refuses %j', async (name, args) => {
  const { prepare, queued } = await start();
  expect(prepare(name, args)).toEqual({ kind: 'refused', message: expect.any(String) });
  expect(queued()).toEqual([]);
});

test('a task is added from the assistant and can be undone', async () => {
  const { prepare, state, queued } = await start();
  const done = await carryOut(
    prepare('add_task', { title: 'Gym', time: '17:30', repeat: ['mon', 'wed'], remindBefore: 30, category: 'fitness', tickOnWorkout: true }),
  );
  expect(done).toMatchObject({
    ok: true,
    card: { title: 'Gym', detail: 'Mon, Wed, 5:30 pm · Fitness · Reminder 30 min before · Ticks after a workout' },
    data: { date: TODAY, time: '17:30', repeat: ['mon', 'wed'], remindBefore: 30, tickOnWorkout: true },
  });
  expect(queued()[0].row).toMatchObject({ user_id: 'u1', source: 'assistant', repeat_days: 5, time_minutes: 1050 });
  expect(await undo(done)).toEqual({ ok: true });
  expect(state().tasks).toEqual(loaded.tasks);
});

test('the question and the result of a new task show what will be stored', async () => {
  const { prepare } = await start();
  const card = { title: 'Call', detail: 'Tomorrow, 9:00 am · General · Reminder at the time' };
  const asked = prepare('add_task', { title: 'Call', date: '2026-12-29', time: '09:00', remindBefore: 0 });
  expect(asked).toMatchObject({ question: 'Add this task?', card });
  expect(await carryOut(asked)).toMatchObject({ card });
  expect(prepare('add_task', { title: 'Plain' })).toMatchObject({ card: { detail: 'Today · General' } });
});

const OFF = 'Notifications are off for VSTREAK, so this reminder will not arrive.';
const reminded = { title: 'Call', time: '18:00', remindBefore: 10 };

test.each([
  ['add_task', reminded],
  ['edit_task', { id: 'daily', remindBefore: 10 }],
])('%s with a reminder asks for notifications, and says if they are not allowed', async (name, args) => {
  mockPermission = 'askable';
  mockAllows = false;
  const { prepare } = await start();
  const asked = prepare(name, args);
  expect(mockAsk).not.toHaveBeenCalled();
  const done = await carryOut(asked);
  expect(mockAsk).toHaveBeenCalledTimes(1);
  expect(await (done.ok && done.warning)).toBe(OFF);
});

test('allowed, there is nothing to warn of', async () => {
  const { prepare } = await start();
  const done = await carryOut(prepare('add_task', reminded));
  expect(await (done.ok && done.warning)).toBeNull();
  expect(done).toMatchObject({ data: expect.not.objectContaining({ warning: expect.anything() }) });
});

test('switched off already, the model is told too', async () => {
  mockPermission = 'denied';
  mockAllows = false;
  const { prepare } = await start();
  expect(await carryOut(prepare('add_task', reminded))).toMatchObject({ data: { warning: OFF } });
});

test.each([
  ['add_task', { title: 'Plain' }],
  ['edit_task', { id: 'a', title: 'Call tutor' }],
  ['complete_task', { id: 'daily' }],
])('%s sets no reminder, so nothing is asked', async (name, args) => {
  const { prepare } = await start();
  expect(await carryOut(prepare(name, args))).not.toHaveProperty('warning');
  expect(mockAsk).not.toHaveBeenCalled();
});

test('a tick has Undo, and takes the Undo of the Tasks screen away', async () => {
  const { prepare, state, client } = await start();
  const done = await carryOut(prepare('complete_task', { id: 'daily' }));
  expect(done).toMatchObject({ card: { title: 'Read', detail: 'Today, 6:00 pm' } });
  expect(clearNotice).toHaveBeenCalledTimes(1);
  expect(client.getQueryData(xpKeys.total('u1'))).toBe(210);
  await undo(done);
  expect(state().days.find((d) => d.taskId === 'daily')?.status).toBe('none');
});

test('only the latest change can be undone; an older card says why not', async () => {
  const { prepare } = await start();
  const first = await carryOut(prepare('add_task', { title: 'One' }));
  const second = await carryOut(prepare('add_task', { title: 'Two' }));
  expect(await undo(first)).toEqual({ ok: false, message: 'Something has changed since, so this can no longer be undone.' });
  expect(await undo(second)).toEqual({ ok: true });
});

test('a card shows what is stored and what changes', async () => {
  const { prepare } = await start();
  expect(prepare('move_task', { id: 'essay', toDate: TODAY, toTime: '18:00' })).toMatchObject({
    question: 'Move this task?',
    card: { title: 'Essay', detail: 'Yesterday → Today, 6:00 pm' },
  });
  expect(prepare('edit_task', { id: 'a', title: 'Call tutor', category: 'study' })).toMatchObject({
    card: { title: 'Email tutor → Call tutor', detail: 'Today · General → Study' },
  });
  expect(prepare('skip_task', { id: 'daily' })).toMatchObject({ card: { detail: 'Missed 7 times, last yesterday' } });
  expect(prepare('delete_task', { id: 'daily' })).toMatchObject({
    question: 'Delete this repeating task?',
    card: { detail: 'Daily, 6:00 pm · Past days keep their results' },
  });
});

test('an edit keeps what was not given; null clears', async () => {
  const timed = task('t', { timeMinutes: 600, remindBefore: 10 });
  const { prepare, state } = await start({ state: { tasks: [timed], days: [], wonDays: [] } });
  await carryOut(prepare('edit_task', { id: 't', title: 'New' }));
  expect(state().tasks).toEqual([{ ...timed, title: 'New' }]);
  await carryOut(prepare('edit_task', { id: 't', time: null }));
  expect(state().tasks).toEqual([{ ...timed, title: 'New', timeMinutes: null, remindBefore: null }]);
});

test('the copy that a moved or changed series leaves is from the assistant', async () => {
  const { prepare, state } = await start();
  const moved = await carryOut(prepare('move_task', { id: 'daily', date: YESTERDAY, toDate: TODAY }));
  expect(moved).toMatchObject({ card: { title: 'Read', detail: 'Today, 6:00 pm' } });
  expect(state().tasks.at(-1)).toMatchObject({ title: 'Read', repeatDays: null, source: 'assistant' });
  await carryOut(prepare('edit_task', { id: 'daily', repeat: ['mon'] }));
  expect(state().tasks.at(-1)).toMatchObject({ title: 'Read', repeatDays: 1, source: 'assistant' });
  expect(state().tasks.find((t) => t.id === 'daily')?.source).toBe('manual');
});

// Days older than a year are not loaded, so a ticked one would look open.
const old = task('old', { localDate: '2025-01-01', repeatDays: 127 });

test.each([
  ['complete_task', { id: 'old', date: '2025-12-27' }],
  ['move_task', { id: 'old', date: '2025-12-27', toDate: TODAY }],
])('%s refuses a day that is not loaded: %j', async (name, args) => {
  const { prepare, queued } = await start({ state: { tasks: [old], days: [], wonDays: [] } });
  expect(prepare(name, args)).toEqual({ kind: 'refused', message: 'Only the last year is known.' });
  expect(queued()).toEqual([]);
});

test.each([
  ['complete_task', { id: 'old', date: '2025-12-28' }],
  ['move_task', { id: 'old', date: '2025-12-28', toDate: TODAY }],
])('%s takes the oldest loaded day: %j', async (name, args) => {
  const { prepare } = await start({ state: { tasks: [old], days: [], wonDays: [] } });
  expect(prepare(name, args).kind).toBe('ask');
});

test('a confirm after the task has changed, or was ticked, does nothing', async () => {
  const { client, prepare, queued } = await start();
  const asked = [
    prepare('edit_task', { id: 'a', title: 'x' }),
    prepare('delete_task', { id: 'daily' }),
    prepare('move_task', { id: 'essay', toDate: TODAY }),
  ];
  await act(async () => {
    client.setQueryData<TaskState>(taskKeys.state('u1'), {
      tasks: [task('a', { title: 'Other' }), daily],
      days: [day('daily', TODAY, 'done')],
      wonDays: [],
    });
  });
  for (const p of asked) expect(await carryOut(p)).toEqual({ ok: false, message: expect.stringContaining('changed') });
  expect(queued()).toEqual([]);
});

test('a confirm after a refetch that changed nothing still works', async () => {
  const { client, prepare } = await start();
  const asked = prepare('delete_task', { id: 'a' });
  await act(async () => {
    client.setQueryData<TaskState>(taskKeys.state('u1'), JSON.parse(JSON.stringify(loaded)));
  });
  expect(await carryOut(asked)).toMatchObject({ ok: true, data: { deleted: 'a' } });
});

test('a confirm after midnight does nothing: the card said Today', async () => {
  const { prepare } = await start();
  const asked = prepare('delete_task', { id: 'a' });
  jest.setSystemTime(new Date('2026-12-28T16:01:00Z'));
  expect(await carryOut(asked)).toMatchObject({ ok: false });
});

test('the agenda says what is open, done and missed', async () => {
  const { prepare } = await start();
  const agenda = read(prepare('get_agenda', {}));
  expect(agenda.tasks).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ id: 'a', status: 'open', time: null }),
      expect.objectContaining({ id: 'done', status: 'done' }),
      expect.objectContaining({ id: 'daily', status: 'open', time: '18:00', repeats: true }),
    ]),
  );
  expect(agenda.missed).toContainEqual({ id: 'essay', title: 'Essay', latestDate: YESTERDAY, times: 1 });
  const past = read(prepare('get_agenda', { from: YESTERDAY, to: YESTERDAY }));
  expect(past.tasks).toContainEqual(expect.objectContaining({ id: 'essay', status: 'missed' }));
});

test('reads return at most 50 rows and say how many there are', async () => {
  const many = Array.from({ length: 60 }, (_, i) => task(`t${i}`));
  const { prepare } = await start({ state: { tasks: [...many, essay], days: [], wonDays: [] } });
  const agenda = read(prepare('get_agenda', {}));
  expect(agenda).toMatchObject({ found: 60, missed: [], missedFound: 1 });
  expect(agenda.tasks).toHaveLength(50);
  const list = read(prepare('list_tasks', {}));
  expect(list).toMatchObject({ found: 61 });
  expect(list.tasks).toHaveLength(50);
});

test('progress is the total, the level and the streak', async () => {
  const { prepare } = await start();
  expect(read(prepare('get_progress', {}))).toEqual({ xp: 200, level: 'Grinder', nextLevelAt: 250, streak: 0 });
});

test('ready only when the profile, the tasks and the XP total have loaded', async () => {
  expect((await start()).module().ready).toBe(true);
  const none = await start({ state: null });
  expect(none.module().ready).toBe(false);
  expect(none.prepare('add_task', { title: 'x' }).kind).toBe('refused');
  const noXp = await start({ xp: null });
  expect(noXp.module().ready).toBe(false);
  expect(noXp.prepare('get_progress', {}).kind).toBe('refused');
  mockProfile = undefined;
  expect((await start()).module().ready).toBe(false);
});

test('while it is not connected it offers the form', () => {
  expect(tasksAssistant.start).toMatchObject({ label: 'New task', route: '/tasks/add' });
});
