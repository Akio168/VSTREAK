import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, AppState, Linking, type AlertButton, type AppStateStatus } from 'react-native';
import { day, task } from '@/modules/tasks/fixtures';
import { MoveSheet } from '@/modules/tasks/components/MoveSheet';
import { clearNotice, report } from '@/modules/tasks/components/notice';
import { TaskForm } from '@/modules/tasks/screens/TaskForm';
import { TasksHome } from '@/modules/tasks/screens/TasksHome';
import type { TaskState } from '@/modules/tasks/state';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
const mockPush = jest.fn();
const mockBack = jest.fn();
const mockSetParams = jest.fn();
const mockRouter = { push: mockPush, back: mockBack, setParams: mockSetParams };
let mockParams: { id?: string; day?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => mockParams,
  usePreventRemove: () => () => undefined,
  Stack: { Screen: () => null },
}));
jest.mock('@expo/ui/community/datetime-picker', () => () => null);
// The props of each menu, by title.
let mockMenus: Record<string, any> = {};
jest.mock('@expo/ui/community/menu', () => ({
  MenuView: (props: any) => {
    mockMenus[props.title] = props;
    return props.children;
  },
}));
const mockReminders = { permission: jest.fn(), ask: jest.fn() };
jest.mock('@/core/reminders/reminders', () => ({
  get reminders() {
    return mockReminders;
  },
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }: { children: React.ReactNode }) => children }));
jest.mock('@/ui/useLargeText', () => ({ useLargeText: () => false }));
let mockReduce = false;
jest.mock('@/ui/useReduceMotion', () => ({ useReduceMotion: () => mockReduce }));
// Wednesday 30 December 2026, 2 pm UTC.
jest.mock('@/core/useToday', () => ({ useToday: () => ({ today: '2026-12-30', nowMs: Date.parse('2026-12-30T14:00:00Z') }) }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC' } }) }));
jest.mock('@/core/auth/AuthProvider', () => ({ useAuth: () => ({ session: { user: { id: 'u' } } }) }));
let mockState: TaskState | undefined;
let mockWorkouts = false;
jest.mock('@/core/training/workoutToday', () => ({ useHasWorkoutToday: () => mockWorkouts }));
jest.mock('@/modules/tasks/hooks/useTaskState', () => ({ useTaskState: () => ({ data: mockState }) }));
let mockPaused = 0;
let mockProgress: any;
jest.mock('@/modules/tasks/hooks/useProgress', () => ({ useProgress: () => ({ data: mockProgress }) }));
let mockLoad = { failed: false, outdated: false, retry: jest.fn() };
jest.mock('@/modules/tasks/hooks/useTasksLoad', () => ({ useTasksLoad: () => mockLoad }));
const mockActions = {
  createTask: jest.fn(),
  completeTask: jest.fn(),
  reopenTask: jest.fn(),
  editTask: jest.fn(),
  moveTask: jest.fn(),
  skipTask: jest.fn(),
  deleteTask: jest.fn(),
  undo: jest.fn(),
};
jest.mock('@/modules/tasks/hooks/useTaskActions', () => ({ useTaskActions: () => mockActions }));
jest.mock('@/core/offline/syncStatus', () => ({ useSyncStatus: () => ({ pending: mockPaused, paused: mockPaused }) }));
jest.mock('@/modules/tasks/components/useWaitingTasks', () => ({ useWaitingTasks: () => new Set(['groceries']) }));

const wrote = { ok: true, value: { tasks: [], removed: [], days: [], xp: [] }, writes: [{ table: 'task_days', row: { user_id: 'u' } }], undo: [] };
const nothing = { ok: true, value: {}, writes: [], undo: [] };
const level = { name: 'Veteran', from: 500, next: 1000 };
const state = (over: Partial<TaskState> = {}): TaskState => ({
  tasks: [
    task('email', { title: 'Email tutor', localDate: '2026-12-30', timeMinutes: 11 * 60, category: 'study' }),
    task('read', { title: 'Read', localDate: '2026-12-30', timeMinutes: 21 * 60, repeatDays: 31, remindBefore: 45 }),
    task('groceries', { title: 'Buy groceries', localDate: '2026-12-30' }),
    task('assignment', { title: 'Submit assignment', localDate: '2026-12-29', timeMinutes: 18 * 60 }),
  ],
  days: [day('groceries', '2026-12-30', 'done')],
  wonDays: [],
  ...over,
});
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const tick = (name: string) => fireEvent.press(screen.getByRole('checkbox', { name }));

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  clearNotice();
  mockParams = {};
  mockMenus = {};
  mockReminders.permission.mockResolvedValue('granted');
  mockReminders.ask.mockResolvedValue(true);
  mockWorkouts = false;
  mockReduce = false;
  mockPaused = 0;
  mockState = state();
  mockProgress = { xp: 600, level, streak: 12 };
  mockLoad = { failed: false, outdated: false, retry: jest.fn() };
  for (const action of Object.values(mockActions)) action.mockReturnValue(wrote);
});

describe('Tasks screen', () => {
  test('shows the level, the missed task and the day’s tasks with what is overdue, repeats and waits', async () => {
    await render(<TasksHome />);
    expect(screen.getByText('Wednesday 30 December')).toBeTruthy();
    expect(screen.getByLabelText('Veteran, 600 XP, 400 to the next level')).toBeTruthy();
    expect(screen.getByLabelText('12 day streak. 1 of 3 done today. Finish 2 more today to make it 13.')).toBeTruthy();
    expect(screen.getByText('+10 XP a task · +50 XP when all are done')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Submit assignment, Yesterday, 6:00 pm, General' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Email tutor, 11:00 am, Overdue, Study' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Read, 9:00 pm, General, Mon–Fri, Reminder' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Buy groceries, General, Waiting to sync' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tuesday 29 December, Missed' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Wednesday 30 December, today, Open' })).toBeTruthy();
  });

  test('a double press ticks once, and the tick is offered for Undo', async () => {
    await render(<TasksHome />);
    await tick('Email tutor');
    await tick('Email tutor');
    expect(mockActions.completeTask.mock.calls).toEqual([['email', '2026-12-30']]);
    await press('Undo');
    expect(mockActions.undo).toHaveBeenCalledWith(wrote);
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  const late = (id: string) => task(id, { title: id, localDate: '2026-12-29' });
  test.each([
    ['a series', [task('walk', { title: 'walk', localDate: '2026-12-27', repeatDays: 127 })], 'walk', '2026-12-29'],
    ['two single tasks', [late('alpha'), late('beta')], 'alpha', '2026-12-29'],
  ])('a double press in Missed ticks once, with %s', async (_, tasks, name, date) => {
    mockState = state({ tasks, days: [] });
    const view = await render(<TasksHome />);
    mockActions.completeTask.mockImplementation((id: string, localDate: string) => {
      mockState = state({ tasks, days: [day(id, localDate, 'done')] });
      return wrote;
    });
    // The first row of Missed comes before the day's own.
    const first = () => fireEvent.press(screen.getAllByRole('checkbox')[0]);
    await first();
    await view.rerender(<TasksHome />);
    await first();
    expect(mockActions.completeTask.mock.calls).toEqual([[name, date]]);
  });

  // Email and Read are done and the assignment of yesterday is gone: one tick is left, and it wins today.
  const lastTick = () => {
    const tasks = state().tasks.filter((t) => t.id !== 'assignment');
    const before = [day('groceries', '2026-12-30', 'done'), day('read', '2026-12-30', 'done')];
    const earlier = Array.from({ length: 12 }, (_, i) => `2026-12-${18 + i}`);
    mockState = state({ tasks, days: before, wonDays: earlier });
    mockProgress = { xp: 720, level, streak: 12 };
    const xp = [
      { source: 'task', refId: 'email:2026-12-30', localDate: '2026-12-30' },
      { source: 'day', refId: '2026-12-30', localDate: '2026-12-30' },
    ];
    mockActions.completeTask.mockImplementation(() => {
      mockState = state({ tasks, days: [...before, day('email', '2026-12-30', 'done')], wonDays: [...earlier, '2026-12-30'] });
      mockProgress = { xp: 780, level, streak: 13 };
      return { ...wrote, value: { tasks: [], removed: [], days: [day('email', '2026-12-30', 'done')], xp } };
    });
  };

  test('the last tick lights the flame, says what it earned, and settles', async () => {
    jest.useFakeTimers();
    lastTick();
    const view = await render(<TasksHome />);
    expect(screen.getByTestId('flame-unlit')).toBeTruthy();
    await tick('Email tutor');
    await view.rerender(<TasksHome />);
    expect(screen.getByText('+60 XP')).toBeTruthy();
    expect(screen.getByTestId('burst')).toBeTruthy();
    expect(screen.getByText('13 days · +60 XP')).toBeTruthy();
    await act(async () => jest.advanceTimersByTime(2000));
    expect(screen.queryByTestId('burst')).toBeNull();
    expect(screen.queryByText('+60 XP')).toBeNull();
    expect(screen.getByText('Done for today. See you tomorrow.')).toBeTruthy();
    expect(screen.getByText('+50 XP earned today')).toBeTruthy();
    jest.useRealTimers();
  });

  test('with Reduce Motion the last tick goes straight to the lit flame', async () => {
    mockReduce = true;
    lastTick();
    const view = await render(<TasksHome />);
    await tick('Email tutor');
    await view.rerender(<TasksHome />);
    expect(screen.queryByTestId('burst')).toBeNull();
    expect(screen.queryByText('+60 XP')).toBeNull();
    expect(screen.getByText('Done for today. See you tomorrow.')).toBeTruthy();
    expect(screen.getByText('13 days · +60 XP')).toBeTruthy();
  });

  test('a day with a moved task fills the flame and does not light it', async () => {
    mockState = state({ days: [...['email', 'groceries'].map((id) => day(id, '2026-12-30', 'done')), day('read', '2026-12-30', 'moved')] });
    await render(<TasksHome />);
    expect(screen.queryByTestId('flame-lit')).toBeNull();
    expect(screen.getByTestId('flame-fill', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('A task was moved today, so no +50. Your streak stays at 12.')).toBeTruthy();
    expect(screen.getByText('+10 XP a task · no +50 today')).toBeTruthy();
  });

  test('a won day of the week shows its flame, also in the month', async () => {
    mockState = state({ wonDays: ['2026-12-28'] });
    await render(<TasksHome />);
    expect(screen.getByRole('button', { name: 'Monday 28 December, Won' })).toBeTruthy();
    await press('Month');
    expect(screen.getByRole('button', { name: 'Monday 28 December, Won' })).toBeTruthy();
    expect(screen.getByText('Won')).toBeTruthy();
    await press('Week');
    expect(screen.getByRole('button', { name: 'Month' })).toBeTruthy();
  });

  test('a day with everything skipped is not all done', async () => {
    mockState = state({ days: ['email', 'read', 'groceries'].map((id) => day(id, '2026-12-30', 'skipped')) });
    await render(<TasksHome />);
    expect(screen.queryByText('All done')).toBeNull();
  });

  test('offline says how many changes wait', async () => {
    mockPaused = 1;
    await render(<TasksHome />);
    expect(screen.getByText('1 change waiting for connection')).toBeTruthy();
  });

  test('an action that wrote nothing keeps the Undo there was, and a refused one says why', async () => {
    await render(<TasksHome />);
    await act(async () => report(wrote as never, 'Completed “Read”'));
    await act(async () => report(nothing as never, 'Again'));
    expect(screen.getByText('Completed “Read”')).toBeTruthy();
    await act(async () => report({ ok: false, message: 'That task is no longer there.' }, ''));
    expect(screen.getByText('That task is no longer there.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  test('a later day cannot be ticked, and a new task starts on it', async () => {
    await render(<TasksHome />);
    await press('Thursday 31 December, Open');
    expect(screen.getByRole('checkbox', { name: 'Read' }).props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByText('You can tick these on Thursday.')).toBeTruthy();
    await press('New task');
    expect(mockPush).toHaveBeenCalledWith('/tasks/add?day=2026-12-31');
  });

  test('a past day with nothing says so without offering to add to it', async () => {
    await render(<TasksHome />);
    await press('Monday 28 December');
    expect(screen.getByText('Nothing planned')).toBeTruthy();
    expect(screen.queryByText('A new task starts on this day.')).toBeNull();
    await press('New task');
    expect(mockPush).toHaveBeenCalledWith('/tasks/add');
  });

  test('a tapped reminder selects its day, once', async () => {
    mockParams = { day: '2026-12-31' };
    const view = await render(<TasksHome />);
    expect(screen.getByRole('header', { name: 'Thursday 31 December' })).toBeTruthy();
    expect(mockSetParams.mock.calls).toEqual([[{ day: undefined }]]);
    mockParams = {};
    await view.rerender(<TasksHome />);
    await press('Wednesday 30 December, today, Open');
    expect(screen.getByRole('header', { name: 'Today' })).toBeTruthy();
  });

  test.each(['2026-02-30', 'soon', '2020-01-01'])('stays on today for the day %s', async (value) => {
    mockParams = { day: value };
    await render(<TasksHome />);
    expect(screen.getByRole('header', { name: 'Today' })).toBeTruthy();
  });

  test('the month shows a key, and pages by month', async () => {
    await render(<TasksHome />);
    await press('Month');
    expect(screen.getByText('December 2026')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
    await press('Next month');
    expect(screen.getByText('January 2027')).toBeTruthy();
  });

  test('no tasks yet', async () => {
    mockState = state({ tasks: [], days: [] });
    mockProgress = { xp: 0, level: { name: 'Rookie', from: 0, next: 100 }, streak: 0 };
    await render(<TasksHome />);
    expect(screen.getByText('Add your first task to start a streak.')).toBeTruthy();
    expect(screen.queryByText('Missed')).toBeNull();
    expect(screen.queryByText('Today')).toBeNull();
  });

  test('loading shows no level, marks or empty state', async () => {
    mockState = undefined;
    mockProgress = undefined;
    await render(<TasksHome />);
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(screen.queryByText('day streak')).toBeNull();
    expect(screen.queryByText(/Veteran/)).toBeNull();
    expect(screen.queryByTestId(/^mark-/)).toBeNull();
  });

  test('saved tasks wait for the XP, so that the flame does not push them down', async () => {
    mockProgress = undefined;
    await render(<TasksHome />);
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  test('a failed first load offers to try again, and saved tasks are kept with a notice', async () => {
    mockState = undefined;
    mockProgress = undefined;
    mockLoad.failed = true;
    const view = await render(<TasksHome />);
    expect(screen.getByText('Couldn’t load your tasks')).toBeTruthy();
    await press('Try again');
    expect(mockLoad.retry).toHaveBeenCalled();
    // Only the XP total failed.
    mockState = state();
    await view.rerender(<TasksHome />);
    expect(screen.getByText('Couldn’t refresh. Showing what is saved.')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Email tutor' })).toBeTruthy();
  });

  test('a new level is said once, and not for the level first seen', async () => {
    const view = await render(<TasksHome />);
    await act(async () => undefined);
    expect(screen.queryByText(/You reached/)).toBeNull();
    mockProgress = { xp: 1000, level: { name: 'All-Star', from: 1000, next: 2000 }, streak: 13 };
    await view.rerender(<TasksHome />);
    await act(async () => undefined);
    expect(screen.getByText('You reached All-Star')).toBeTruthy();
    await press('OK');
    expect(screen.queryByText(/You reached/)).toBeNull();
    // Unticked and ticked again.
    for (const next of [level, { name: 'All-Star', from: 1000, next: 2000 }]) {
      mockProgress = { xp: next.from, level: next, streak: 13 };
      await view.rerender(<TasksHome />);
      await act(async () => undefined);
    }
    expect(screen.queryByText(/You reached/)).toBeNull();
  });
});

describe('Move sheet', () => {
  const missed = { task: task('read', { title: 'Read', repeatDays: 127, timeMinutes: 1260 }), localDate: '2026-12-29', times: 3 };
  const close = jest.fn();

  test('moves the latest missed day, once for two presses', async () => {
    await render(<MoveSheet missed={missed} today="2026-12-30" onClose={close} />);
    expect(screen.getByText('Missed 3 times, last yesterday')).toBeTruthy();
    await press('Tomorrow');
    await press('Move to tomorrow');
    await press('Move to tomorrow');
    expect(mockActions.moveTask.mock.calls).toEqual([['read', '2026-12-29', { localDate: '2026-12-31', timeMinutes: 1260 }]]);
    expect(close).toHaveBeenCalledTimes(1);
  });

  test('skips them all, and deleting asks first about the series', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    await render(<MoveSheet missed={missed} today="2026-12-30" onClose={close} />);
    await press('Delete task');
    expect(alert.mock.calls[0][0]).toBe('Delete this repeating task?');
    expect(mockActions.deleteTask).not.toHaveBeenCalled();
    await act(async () => (alert.mock.calls[0][2] as AlertButton[])[1].onPress!());
    expect(mockActions.deleteTask).toHaveBeenCalledWith('read');
  });

  test('a refusal stays on the sheet', async () => {
    mockActions.skipTask.mockReturnValue({ ok: false, message: 'That task is no longer there.' });
    await render(<MoveSheet missed={missed} today="2026-12-30" onClose={close} />);
    await press('Skip all 3');
    expect(screen.getByText('That task is no longer there.')).toBeTruthy();
    expect(close).not.toHaveBeenCalled();
  });
});

describe('Task form', () => {
  const title = (text: string) => fireEvent.changeText(screen.getByLabelText('Title'), text);

  test('adds a task on the given day, once for two presses', async () => {
    mockParams = { day: '2027-01-02' };
    await render(<TaskForm />);
    expect(screen.getByRole('button', { name: 'Add task' }).props.accessibilityState).toMatchObject({ disabled: true });
    await title('Buy milk');
    await act(async () => mockMenus.Category.onPressAction({ nativeEvent: { event: 'personal' } }));
    await press('Add task');
    await press('Add task');
    expect(mockActions.createTask.mock.calls).toEqual([
      [{ title: 'Buy milk', category: 'personal', localDate: '2027-01-02', timeMinutes: null, repeatDays: null, remindBefore: null, tickOnWorkout: false }],
    ]);
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  test('some days needs a day', async () => {
    await render(<TaskForm />);
    await title('Gym');
    await press('Some days');
    expect(screen.getByRole('button', { name: 'Add task' }).props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Monday' }));
    await press('Add task');
    expect(mockActions.createTask.mock.calls[0][0]).toMatchObject({ repeatDays: 1 });
  });

  test('editing a series sends only what changed, never its start', async () => {
    mockParams = { id: 'read' };
    await render(<TaskForm />);
    expect(screen.getByText('Changes apply to the whole series. Past days keep their results.')).toBeTruthy();
    expect(screen.queryByText('Day')).toBeNull();
    await title('Read more');
    await press('Remove time');
    await press('Save changes');
    expect(mockActions.editTask.mock.calls).toEqual([['read', { title: 'Read more', timeMinutes: null, remindBefore: null }]]);
  });

  const OFF = 'Notifications are off for VSTREAK, so this reminder will not arrive. You can still save the task.';
  const remind = (event: string) => act(async () => mockMenus.Reminder.onPressAction({ nativeEvent: { event } }));
  const editEmail = async () => {
    mockParams = { id: 'email' };
    await render(<TaskForm />);
  };

  test('a task without a time has no reminder row', async () => {
    mockParams = { id: 'groceries' };
    await render(<TaskForm />);
    expect(mockMenus.Reminder).toBeUndefined();
  });

  test('a reminder can be chosen, which asks for permission, and is saved', async () => {
    mockReminders.permission.mockResolvedValue('askable');
    await editEmail();
    expect(mockReminders.ask).not.toHaveBeenCalled();
    expect(screen.queryByText(OFF)).toBeNull();
    expect(mockMenus.Reminder.actions.map((a: any) => a.title)).toEqual([
      'None',
      'At the time',
      '10 min before',
      '30 min before',
      '1 hour before',
      '1 day before',
    ]);
    await remind('30');
    expect(mockReminders.ask).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(OFF)).toBeNull();
    expect(screen.getByRole('button', { name: 'Reminder, 30 min before' })).toBeTruthy();
    await press('Save changes');
    expect(mockActions.editTask.mock.calls).toEqual([['email', { remindBefore: 30 }]]);
  });

  test('refused, it says so with a link to the phone’s settings, asks no more, and still saves', async () => {
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    // Android may be asked a second time.
    mockReminders.permission.mockResolvedValue('askable');
    mockReminders.ask.mockResolvedValue(false);
    await editEmail();
    await remind('0');
    expect(screen.getByText(OFF)).toBeTruthy();
    await remind('10');
    expect(mockReminders.ask).toHaveBeenCalledTimes(1);
    await press('Open Settings');
    expect(open).toHaveBeenCalled();
    await press('Save changes');
    expect(mockActions.editTask.mock.calls).toEqual([['email', { remindBefore: 10 }]]);
    open.mockRestore();
  });

  test('says nothing before the phone’s question is answered', async () => {
    let answer!: (allowed: boolean) => void;
    mockReminders.permission.mockResolvedValue('askable');
    mockReminders.ask.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await editEmail();
    await remind('0');
    expect(screen.queryByText(OFF)).toBeNull();
    await act(async () => answer(false));
    expect(screen.getByText(OFF)).toBeTruthy();
  });

  test('the note goes when notifications were allowed in the phone’s settings', async () => {
    // The preset has already mocked it, so one call is replaced instead of restoring it afterwards.
    let change!: (state: AppStateStatus) => void;
    jest.spyOn(AppState, 'addEventListener').mockImplementationOnce((_, handler) => {
      change = handler as typeof change;
      return { remove: jest.fn() } as never;
    });
    mockReminders.permission.mockResolvedValue('denied');
    mockParams = { id: 'read' };
    await render(<TaskForm />);
    expect(screen.getByText(OFF)).toBeTruthy();
    mockReminders.permission.mockResolvedValue('granted');
    await act(async () => change('active'));
    expect(screen.queryByText(OFF)).toBeNull();
  });

  test('a phone that was never asked offers to ask, for a reminder set elsewhere', async () => {
    mockReminders.permission.mockResolvedValue('askable');
    mockParams = { id: 'read' };
    await render(<TaskForm />);
    expect(screen.getByRole('button', { name: 'Reminder, 45 min before' })).toBeTruthy();
    await press('Allow notifications');
    expect(screen.queryByText(OFF)).toBeNull();
  });

  const NOTE = 'Ticked for you on a day when you finish a workout.';
  const workoutSwitch = () => screen.queryByRole('switch', { name: 'Tick after a workout' });

  test('has no workout switch when nothing tells of workouts', async () => {
    await render(<TaskForm />);
    expect(workoutSwitch()).toBeNull();
  });

  test('a new task can be ticked after a workout', async () => {
    mockWorkouts = true;
    await render(<TaskForm />);
    await title('Pull day');
    expect(screen.queryByText(NOTE)).toBeNull();
    await fireEvent(workoutSwitch()!, 'valueChange', true);
    expect(screen.getByText(NOTE)).toBeTruthy();
    await press('Add task');
    expect(mockActions.createTask.mock.calls[0][0]).toMatchObject({ tickOnWorkout: true });
  });

  test('turning the switch on for a saved task sends only that', async () => {
    mockWorkouts = true;
    mockParams = { id: 'read' };
    await render(<TaskForm />);
    await fireEvent(workoutSwitch()!, 'valueChange', true);
    await press('Save changes');
    expect(mockActions.editTask.mock.calls).toEqual([['read', { tickOnWorkout: true }]]);
  });

  test('a task that is gone says so', async () => {
    mockParams = { id: 'nope' };
    await render(<TaskForm />);
    expect(screen.getByText('Task not found.')).toBeTruthy();
  });
});

test('the assistant button opens the assistant from Tasks', async () => {
  await render(<TasksHome />);
  await fireEvent.press(screen.getByRole('button', { name: 'Assistant' }));
  expect(mockPush).toHaveBeenCalledWith('/assistant?from=tasks');
});
