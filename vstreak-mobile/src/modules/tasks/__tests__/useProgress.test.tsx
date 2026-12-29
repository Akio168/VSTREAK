import { act, renderHook, waitFor } from '@testing-library/react-native';
import { supabase } from '@/core/supabase/client';
import { useProgress } from '@/modules/tasks/hooks/useProgress';
import { useTaskActions } from '@/modules/tasks/hooks/useTaskActions';
import { useTaskState } from '@/modules/tasks/hooks/useTaskState';
import { useTasksLoad } from '@/modules/tasks/hooks/useTasksLoad';
import { flush, setup } from '@/modules/tasks/testing';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u1' } } }) }));
jest.mock('@/core/profile/profile', () => ({
  useProfile: () => ({ data: { timezone: 'UTC' }, isError: false, fetchStatus: 'idle', refetch: jest.fn() }),
}));
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

const now = () => new Date('2026-12-28T12:00:00Z');
const row = {
  id: 'a',
  title: 'Read',
  category: 'study',
  local_date: '2026-12-28',
  time_minutes: null,
  repeat_days: null,
  repeat_until: null,
  remind_before: null,
  tick_on_workout: false,
  source: 'manual',
};

type Answer = { data: unknown; error: { message: string } | null };
let answers: Record<string, () => Answer | Promise<Answer>>;
const calls: [string, string, ...unknown[]][] = [];

beforeEach(() => {
  calls.length = 0;
  answers = {
    tasks: () => ({ data: [row], error: null }),
    task_days: () => ({ data: [{ task_id: 'a', local_date: '2026-12-27', status: 'done', done_at: '2026-12-27T01:00:00+00:00', dropped: false, missed: false }], error: null }),
    xp_events: () => ({ data: [{ local_date: '2026-12-27' }], error: null }),
    xp_totals: () => ({ data: { total: 120 }, error: null }),
  };
  (supabase.from as jest.Mock).mockImplementation((table: string) => {
    const query: Record<string, unknown> = {};
    for (const method of ['select', 'is', 'or', 'eq', 'gte', 'order']) {
      query[method] = (...args: unknown[]) => {
        calls.push([table, method, ...args]);
        return query;
      };
    }
    query.range = async () => answers[table]();
    query.maybeSingle = async () => answers[table]();
    return query;
  });
});

test('the state is what is not deleted or old, mapped from the three tables', async () => {
  const { wrapper } = setup();
  const { result } = await renderHook(() => useTaskState({ now }), { wrapper });
  await waitFor(() => expect(result.current.data).toBeDefined());
  expect(result.current.data).toMatchObject({
    tasks: [{ id: 'a', localDate: '2026-12-28' }],
    days: [{ taskId: 'a', doneAt: '2026-12-27T01:00:00.000Z' }],
    wonDays: ['2026-12-27'],
  });
  expect(calls).toEqual(
    expect.arrayContaining([
      ['tasks', 'is', 'deleted_at', null],
      ['tasks', 'or', 'local_date.gte.2025-12-28,repeat_until.gte.2025-12-28,and(repeat_days.not.is.null,repeat_until.is.null)'],
      ['task_days', 'gte', 'local_date', '2025-12-28'],
      ['xp_events', 'eq', 'source', 'day'],
      ['xp_events', 'gte', 'local_date', '2025-12-28'],
    ]),
  );
});

test('progress is nothing until the tasks and the total have both loaded', async () => {
  let finish!: (answer: Answer) => void;
  answers.xp_totals = () => new Promise((resolve) => (finish = resolve));
  const { wrapper } = setup();
  const { result } = await renderHook(() => ({ progress: useProgress({ now }), state: useTaskState({ now }) }), { wrapper });
  await waitFor(() => expect(result.current.state.data).toBeDefined());
  expect(result.current.progress.data).toBeUndefined();
  await act(async () => {
    finish({ data: { total: 120 }, error: null });
    await flush();
  });
  await waitFor(() => expect(result.current.progress.data).toMatchObject({ xp: 120, streak: 1, level: { name: 'Grinder' } }));
});

test('a failed first load is reported and can be tried again', async () => {
  answers.task_days = () => ({ data: null, error: { message: 'down' } });
  const { wrapper } = setup();
  const { result } = await renderHook(() => ({ load: useTasksLoad({ now }), state: useTaskState({ now }) }), { wrapper });
  await waitFor(() => expect(result.current.load.failed).toBe(true));
  expect(result.current.state.data).toBeUndefined();
  answers.task_days = () => ({ data: [], error: null });
  await act(async () => {
    result.current.load.retry();
    await flush();
  });
  await waitFor(() => expect(result.current.load).toMatchObject({ failed: false, outdated: false }));
});

test('a failed refresh keeps what was loaded and says so', async () => {
  const { wrapper } = setup();
  const { result } = await renderHook(() => ({ load: useTasksLoad({ now }), state: useTaskState({ now }) }), { wrapper });
  await waitFor(() => expect(result.current.state.data).toBeDefined());
  answers.tasks = () => ({ data: null, error: { message: 'down' } });
  await act(async () => {
    await result.current.state.refetch();
  });
  await waitFor(() => expect(result.current.load).toMatchObject({ failed: false, outdated: true }));
  expect(result.current.state.data?.tasks).toHaveLength(1);
});

test('a refresh that is under way does not put the old state back over a tick', async () => {
  const { wrapper } = setup();
  const { result } = await renderHook(() => ({ state: useTaskState({ now }), actions: useTaskActions({ now }) }), { wrapper });
  await waitFor(() => expect(result.current.state.data).toBeDefined());
  let finish!: (answer: Answer) => void;
  answers.task_days = () => new Promise((resolve) => (finish = resolve));
  // The write never ends, so nothing is asked for again.
  const from = (supabase.from as jest.Mock).getMockImplementation()!;
  (supabase.from as jest.Mock).mockImplementation((table: string) => ({ ...from(table), upsert: () => new Promise(() => undefined) }));
  await act(async () => {
    void result.current.state.refetch();
    await flush();
    result.current.actions.completeTask('a', '2026-12-28');
    await flush();
    finish({ data: [], error: null });
    await flush();
  });
  expect(result.current.state.data?.days).toEqual(expect.arrayContaining([expect.objectContaining({ localDate: '2026-12-28', status: 'done' })]));
});
