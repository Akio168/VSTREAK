import { act, render } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import type { WriteRequest } from '@/core/offline/writes';
import { WorkoutTodayProvider, type WorkoutTodaySource } from '@/core/training/workoutToday';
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

test('does not tick again when the tick is taken back or put back to nothing', async () => {
  const { days, queued, client, settle } = await start();
  for (const status of ['open', 'none'] as const) {
    await settle(() => client.setQueryData(taskKeys.state('u1'), { ...loaded, days: [day('gym', TODAY, status)] }));
    expect(days()?.[0].status).toBe(status);
  }
  expect(queued()).toEqual(['task_days', 'xp_events']);
});

test('leaves a task that was ticked by hand, also when that is undone', async () => {
  const { queued, client, settle } = await start({ ...loaded, days: [day('gym', TODAY, 'done')] });
  await settle(() => client.setQueryData(taskKeys.state('u1'), loaded));
  expect(queued()).toEqual([]);
});
