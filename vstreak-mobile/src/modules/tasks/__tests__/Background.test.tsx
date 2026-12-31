import { act, render } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import { AppState } from 'react-native';
import type { WriteRequest } from '@/core/offline/writes';
import { WorkoutTodayProvider, type WorkoutTodaySource } from '@/core/training/workoutToday';
import { phoneCalendar } from '@/core/calendar/phoneCalendar';
import { reminders } from '@/core/reminders/reminders';
import { xpKeys } from '@/core/xp/events';
import { TasksBackground } from '@/modules/tasks/Background';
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
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC' } }) }));
jest.mock('@/core/useToday', () => ({ useToday: () => ({ today: '2026-12-28', nowMs: 0 }) }));
jest.mock('@/core/reminders/reminders', () => ({ reminders: { sync: jest.fn() } }));
jest.mock('@/core/calendar/phoneCalendar', () => ({ phoneCalendar: { sync: jest.fn(), remove: jest.fn() } }));
let mockCalendar: boolean | undefined;
jest.mock('@/core/calendar/calendarSwitch', () => ({ useCalendarSwitch: () => mockCalendar }));
let mockNotice: boolean | undefined;
jest.mock('@/core/reminders/missedNotice', () => ({ useMissedNotice: () => mockNotice }));
jest.mock('@/modules/tasks/components/notice', () => ({ clearNotice: jest.fn() }));
// The cache without the fetch.
jest.mock('@/modules/tasks/hooks/useTaskState', () => {
  const { useQuery } = require('@tanstack/react-query');
  const { taskKeys } = require('@/modules/tasks/keys');
  return { useTaskState: () => useQuery({ queryKey: taskKeys.state('u1'), queryFn: () => null, enabled: false }) };
});

const TODAY = '2026-12-28';
const gym = task('gym', { tickOnWorkout: true });
const loaded: TaskState = { tasks: [gym, task('other')], days: [], wonDays: [] };

let finished: boolean | undefined;
const source: WorkoutTodaySource = ({ children }) => <>{children(finished)}</>;

beforeEach(() => {
  jest.clearAllMocks();
  finished = true;
  mockNotice = false;
  mockCalendar = false;
  onlineManager.setOnline(false);
});
afterEach(() => onlineManager.setOnline(true));

async function start(state: TaskState | null = loaded) {
  const made = setup();
  if (state) made.client.setQueryData(taskKeys.state('u1'), state);
  made.client.setQueryData(xpKeys.total('u1'), 200);
  // A new element each time, so that the source is read again.
  const tree = () => (
    <WorkoutTodayProvider source={source}>
      <TasksBackground />
    </WorkoutTodayProvider>
  );
  const view = await render(tree(), { wrapper: made.wrapper });
  const settle = async (change?: () => void) => {
    await act(async () => {
      change?.();
      await view.rerender(tree());
      await flush();
    });
  };
  await settle();
  const days = () => made.client.getQueryData<TaskState>(taskKeys.state('u1'))?.days;
  const queued = () => made.client.getMutationCache().getAll().map((m) => (m.state.variables as WriteRequest).table);
  return { ...made, settle, days, queued };
}

test('ticks the tasks of today that ask for it, once, with XP', async () => {
  const { days, queued, client, settle } = await start();
  await settle();
  expect(days()).toEqual([expect.objectContaining({ taskId: 'gym', localDate: TODAY, status: 'done' })]);
  expect(queued()).toEqual(['task_days', 'xp_events']);
  expect(client.getQueryData(xpKeys.total('u1'))).toBe(210);
  // An Undo still on screen could no longer be used.
  expect(clearNotice).toHaveBeenCalledTimes(1);
});

test('waits for the workout to be finished and for the tasks to load', async () => {
  finished = undefined;
  const { days, queued, client, settle } = await start(null);
  await settle(() => (finished = true));
  expect(queued()).toEqual([]);
  await settle(() => client.setQueryData(taskKeys.state('u1'), loaded));
  expect(days()).toHaveLength(1);
});

test('does nothing while no workout is finished', async () => {
  finished = false;
  const { queued } = await start();
  expect(queued()).toEqual([]);
  expect(clearNotice).not.toHaveBeenCalled();
});

test.each(['open', 'skipped', 'done'] as const)('leaves a task that is already %s', async (status) => {
  const { queued } = await start({ ...loaded, days: [day('gym', TODAY, status)] });
  expect(queued()).toEqual([]);
});

test('does not tick again when the tick is taken back or could not be saved', async () => {
  const { days, queued, client, settle } = await start();
  for (const status of ['open', 'none'] as const) {
    await settle(() => client.setQueryData(taskKeys.state('u1'), { ...loaded, days: [day('gym', TODAY, status)] }));
    expect(days()?.[0].status).toBe(status);
  }
  expect(queued()).toEqual(['task_days', 'xp_events']);
});

test.each<[string, TaskState]>([
  ['added', { ...loaded, tasks: [task('other')] }],
  ['changed to ask for it', { ...loaded, tasks: [task('gym'), task('other')] }],
  ['moved to today', { ...loaded, tasks: [{ ...gym, localDate: '2026-12-29' }] }],
  ['ticked by hand, when that is undone', { ...loaded, days: [day('gym', TODAY, 'done')] }],
])('a task that is %s after the workout is ticked at once, as it would be after a restart', async (_name, before) => {
  const { days, queued, client, settle } = await start(before);
  expect(queued()).toEqual([]);
  expect(clearNotice).not.toHaveBeenCalled();
  await settle(() => client.setQueryData(taskKeys.state('u1'), loaded));
  expect(days()).toEqual([expect.objectContaining({ taskId: 'gym', localDate: TODAY, status: 'done' })]);
  expect(queued()).toEqual(['task_days', 'xp_events']);
});

test('ticks a second task that is added after the first was ticked', async () => {
  const { days, client, settle } = await start();
  await settle(() =>
    client.setQueryData<TaskState>(taskKeys.state('u1'), (s) => ({ ...s!, tasks: [...s!.tasks, task('run', { tickOnWorkout: true })] })),
  );
  expect(days()?.map((d) => [d.taskId, d.status])).toEqual([['gym', 'done'], ['run', 'done']]);
});

describe('reminders', () => {
  const read = task('read', { repeatDays: 127, timeMinutes: 9 * 60, remindBefore: 0 });
  const synced = () => jest.mocked(reminders.sync).mock.calls.map(([list]) => list.map((r) => r.id));

  beforeEach(() => {
    finished = false;
    jest.useFakeTimers({ now: new Date('2026-12-28T08:00:00Z'), doNotFake: ['setTimeout', 'queueMicrotask', 'nextTick', 'setImmediate'] });
  });
  afterEach(() => jest.useRealTimers());

  test('are planned when the tasks and the setting have loaded, and never before', async () => {
    mockNotice = undefined;
    const { client, settle } = await start(null);
    await settle(() => client.setQueryData(taskKeys.state('u1'), { ...loaded, tasks: [read] }));
    expect(synced()).toEqual([]);
    await settle(() => (mockNotice = true));
    expect(synced()).toHaveLength(1);
    expect(synced()[0].slice(0, 3)).toEqual(['task:read:2026-12-28', 'missed:2026-12-28', 'task:read:2026-12-29']);
  });

  test('are planned again after a change, and when the app comes to the front', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
    const { client, settle } = await start({ ...loaded, tasks: [read] });
    await settle(() => client.setQueryData(taskKeys.state('u1'), { ...loaded, tasks: [read], days: [day('read', TODAY, 'done')] }));
    expect(synced().map((ids) => ids[0])).toEqual(['task:read:2026-12-28', 'task:read:2026-12-29']);
    const change = listen.mock.calls.at(-1)![1];
    change('background');
    expect(synced()).toHaveLength(2);
    change('active');
    expect(synced()).toHaveLength(3);
  });
});

describe('the phone calendar', () => {
  const synced = () => jest.mocked(phoneCalendar.sync).mock.calls.map(([list]) => list.map((e) => e.title));

  beforeEach(() => {
    finished = false;
    mockCalendar = true;
  });

  test('is filled when the tasks and the switch have loaded, and after each change', async () => {
    mockCalendar = undefined;
    const { client, settle } = await start(null);
    await settle(() => (mockCalendar = true));
    expect(synced()).toEqual([]);
    await settle(() => client.setQueryData(taskKeys.state('u1'), loaded));
    await settle(() => client.setQueryData(taskKeys.state('u1'), { ...loaded, days: [day('gym', TODAY, 'done')] }));
    expect(synced()).toEqual([['gym', 'other'], ['✓ gym', 'other']]);
    expect(phoneCalendar.remove).not.toHaveBeenCalled();
  });

  test('is filled again when the app comes to the front', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener').mockReturnValue({ remove: jest.fn() } as never);
    await start();
    listen.mock.calls.forEach(([, change]) => change('active'));
    expect(synced()).toHaveLength(2);
  });

  test('is removed when the switch is off, also at the start, and not before that is known', async () => {
    mockCalendar = undefined;
    const { settle } = await start();
    expect(phoneCalendar.remove).not.toHaveBeenCalled();
    await settle(() => (mockCalendar = false));
    expect(phoneCalendar.remove).toHaveBeenCalledTimes(1);
    expect(synced()).toEqual([]);
  });
});
