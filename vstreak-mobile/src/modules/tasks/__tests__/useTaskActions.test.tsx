import { act, renderHook } from '@testing-library/react-native';
import { onlineManager, type QueryClient } from '@tanstack/react-query';
import { clearUserData } from '@/core/offline/clearUserData';
import type { WriteRequest } from '@/core/offline/writes';
import { supabase } from '@/core/supabase/client';
import { xpKeys } from '@/core/xp/events';
import { day, task } from '@/modules/tasks/fixtures';
import { useTaskActions } from '@/modules/tasks/hooks/useTaskActions';
import { taskKeys } from '@/modules/tasks/keys';
import type { TaskState } from '@/modules/tasks/state';
import { flush, setup } from '@/modules/tasks/testing';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
let mockUser: string | undefined = 'u1';
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: mockUser ? { user: { id: mockUser } } : null }) }));
let mockProfile: { timezone: string } | undefined;
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: mockProfile }) }));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

const TODAY = '2026-12-28';
let time: Date;
const now = () => time;
const loaded: TaskState = { tasks: [task('a')], days: [], wonDays: [] };

beforeEach(() => {
  jest.clearAllMocks();
  mockUser = 'u1';
  mockProfile = { timezone: 'Asia/Singapore' };
  time = new Date('2026-12-28T04:00:00Z');
  onlineManager.setOnline(false);
});
afterEach(() => onlineManager.setOnline(true));

async function start({ state = loaded, xp = 200 }: { state?: TaskState | null; xp?: number | null } = {}) {
  const made = setup();
  if (state) made.client.setQueryData(taskKeys.state('u1'), state);
  if (xp !== null) made.client.setQueryData(xpKeys.total('u1'), xp);
  const hook = await renderHook(() => useTaskActions({ now }), { wrapper: made.wrapper });
  return { ...made, actions: () => hook.result.current };
}

const queued = (client: QueryClient) => client.getMutationCache().getAll().map((m) => m.state.variables as WriteRequest);
const cached = (client: QueryClient) => client.getQueryData<TaskState>(taskKeys.state('u1'));
const total = (client: QueryClient) => client.getQueryData<number>(xpKeys.total('u1'));

async function run<T>(action: () => T): Promise<T> {
  let value!: T;
  await act(async () => {
    value = action();
    await flush();
  });
  return value;
}

test('a tick made offline shows at once, with its XP, and waits with its owner', async () => {
  const { client, actions } = await start();
  await run(() => actions().completeTask('a', TODAY));
  expect(cached(client)?.days).toEqual([expect.objectContaining({ taskId: 'a', status: 'done' })]);
  expect(cached(client)?.wonDays).toEqual([TODAY]);
  expect(total(client)).toBe(260);
  expect(queued(client).map((w) => [w.table, w.row.user_id])).toEqual([
    ['task_days', 'u1'],
    ['xp_events', 'u1'],
    ['xp_events', 'u1'],
  ]);
});

test('unticking takes the XP down, and ticking again does not give it twice', async () => {
  const { client, actions } = await start();
  await run(() => actions().completeTask('a', TODAY));
  await run(() => actions().reopenTask('a', TODAY));
  expect(total(client)).toBe(200);
  await run(() => actions().completeTask('a', TODAY));
  expect(total(client)).toBe(260);
});

test('two quick presses tick once', async () => {
  const { client, actions } = await start();
  await run(() => [actions().completeTask('a', TODAY), actions().completeTask('a', TODAY)]);
  expect(queued(client)).toHaveLength(3);
  expect(total(client)).toBe(260);
});

test('the day is read when pressed: after midnight a tick of yesterday earns no +50', async () => {
  const { client, actions } = await start();
  time = new Date('2026-12-28T16:01:00Z');
  await run(() => actions().completeTask('a', TODAY));
  expect(total(client)).toBe(210);
});

test('undo puts the list and the total back, and queues its writes', async () => {
  const { client, actions } = await start({ state: { ...loaded, tasks: [task('a'), task('b')] } });
  const tick = await run(() => actions().completeTask('a', TODAY));
  await run(() => actions().undo(tick));
  expect(cached(client)?.days.map((d) => d.status)).toEqual(['none']);
  expect(total(client)).toBe(200);
  expect(queued(client).at(-1)).toMatchObject({ table: 'task_days', row: { status: 'none' } });

  const added = await run(() => actions().createTask({ title: 'n', category: 'work' }));
  expect(cached(client)?.tasks).toHaveLength(3);
  await run(() => actions().undo(added));
  expect(cached(client)?.tasks.map((t) => t.id)).toEqual(['a', 'b']);
});

test('an older action cannot be undone, from any screen, and so today cannot earn a task twice', async () => {
  const state = { tasks: [task('a', { localDate: '2026-12-01', repeatDays: 127 })], days: [], wonDays: [] };
  const { client, wrapper, actions } = await start({ state });
  const other = await renderHook(() => useTaskActions({ now }), { wrapper });
  const edit = await run(() => actions().editTask('a', { repeatDays: 1 }));
  const next = cached(client)!.tasks.at(-1)!.id;
  const tick = await run(() => other.result.current.completeTask(next, TODAY));
  const waiting = queued(client).length;
  expect(await run(() => actions().undo(edit))).toMatchObject({ ok: false });
  expect(queued(client)).toHaveLength(waiting);
  expect(total(client)).toBe(260);

  expect(await run(() => actions().undo(tick))).toMatchObject({ ok: true });
  expect(await run(() => actions().undo(tick))).toMatchObject({ ok: false });
  expect(total(client)).toBe(200);
});

test('once the day has changed nothing can be undone: a missed task stays missed', async () => {
  const { client, actions } = await start();
  const added = await run(() => actions().createTask({ title: 'Gym', category: 'fitness' }));
  const before = cached(client);
  const writes = queued(client).length;
  time = new Date('2026-12-28T16:01:00Z');
  expect(await run(() => actions().undo(added))).toEqual({
    ok: false,
    message: 'The day has changed since, so this can no longer be undone.',
  });
  expect(cached(client)).toBe(before);
  expect(queued(client)).toHaveLength(writes);
});

test('it can still be undone late on the same day', async () => {
  const { actions } = await start();
  const added = await run(() => actions().createTask({ title: 'Gym', category: 'fitness' }));
  time = new Date('2026-12-28T15:59:00Z');
  expect(await run(() => actions().undo(added))).toMatchObject({ ok: true });
});

test('an action that is refused or changes nothing leaves the last one to be undone', async () => {
  const { actions } = await start();
  const tick = await run(() => actions().completeTask('a', TODAY));
  await run(() => [actions().completeTask('a', TODAY), actions().completeTask('z', TODAY)]);
  expect(await run(() => actions().undo(tick))).toMatchObject({ ok: true });
});

test('deleting, moving, editing and skipping change the loaded state', async () => {
  const state = { tasks: [task('a'), task('old', { localDate: '2026-12-27' })], days: [], wonDays: [] };
  const { client, actions } = await start({ state });
  await run(() => actions().editTask('a', { title: 'Read' }));
  await run(() => actions().moveTask('a', TODAY, { localDate: '2026-12-29', timeMinutes: null }));
  await run(() => actions().skipTask('old'));
  expect(cached(client)?.tasks[0]).toMatchObject({ title: 'Read', localDate: '2026-12-29' });
  expect(cached(client)?.days).toEqual([
    expect.objectContaining({ taskId: 'a', status: 'none', dropped: true }),
    expect.objectContaining({ taskId: 'old', status: 'skipped', dropped: true }),
  ]);
  await run(() => actions().deleteTask('a'));
  expect(cached(client)?.tasks.map((t) => t.id)).toEqual(['old']);
});

test('a total that has not loaded is not made up', async () => {
  const { client, actions } = await start({ xp: null });
  await run(() => actions().completeTask('a', TODAY));
  expect(total(client)).toBeUndefined();
});

test('the total and the state are asked for again once every write is through', async () => {
  onlineManager.setOnline(true);
  const releases: (() => void)[] = [];
  const upsert = jest.fn(() => new Promise((resolve) => releases.push(() => resolve({ error: null, status: 201 }))));
  (supabase.from as jest.Mock).mockReturnValue({ upsert });
  const { client, actions } = await start();
  const invalidate = jest.spyOn(client, 'invalidateQueries');
  await run(() => actions().completeTask('a', TODAY));
  await run(() => releases[0]());
  await run(() => releases[1]());
  expect(invalidate).not.toHaveBeenCalled();
  await run(() => releases[2]());
  expect(invalidate).toHaveBeenCalledWith({ queryKey: xpKeys.total('u1') });
  expect(invalidate).toHaveBeenCalledWith({ queryKey: taskKeys.state('u1') });
});

test('nothing is done before the profile and the tasks have loaded', async () => {
  const early = await start({ state: null });
  expect(await run(() => early.actions().completeTask('a', TODAY))).toEqual({
    ok: false,
    message: 'Your tasks are still loading. Try again in a moment.',
  });
  mockProfile = undefined;
  const { client, actions } = await start();
  expect(await run(() => actions().completeTask('a', TODAY))).toMatchObject({ ok: false });
  expect(queued(client)).toEqual([]);
});

test('signed out, every action is refused and nothing is queued', async () => {
  mockUser = undefined;
  const { client, actions } = await start();
  const to = { localDate: TODAY, timeMinutes: null };
  const results = await run(() => [
    actions().createTask({ title: 'a', category: 'work' }),
    actions().completeTask('a', TODAY),
    actions().reopenTask('a', TODAY),
    actions().editTask('a', {}),
    actions().moveTask('a', TODAY, to),
    actions().skipTask('a'),
    actions().deleteTask('a'),
  ]);
  expect(results.map((r) => r.ok)).toEqual(Array(7).fill(false));
  expect(queued(client)).toEqual([]);
});

test("signing out drops what waits, and another person cannot undo the first one's tick", async () => {
  const { client, actions } = await start();
  const tick = await run(() => actions().completeTask('a', TODAY));
  await run(() => clearUserData(client, { removeClient: () => undefined }));
  expect(cached(client)).toBeUndefined();
  expect(total(client)).toBeUndefined();
  expect(queued(client)).toEqual([]);

  mockUser = 'u2';
  const next = await start({ state: null });
  expect(await run(() => next.actions().undo(tick))).toMatchObject({ ok: false });
  expect(queued(next.client)).toEqual([]);
});

test('an unticked row from the server keeps the won day out of the total', async () => {
  const state = { tasks: [task('a'), task('b')], days: [day('a', TODAY, 'open'), day('b', TODAY, 'done')], wonDays: [TODAY] };
  const { client, actions } = await start({ state, xp: 10 });
  await run(() => actions().completeTask('a', TODAY));
  expect(total(client)).toBe(70);
});
