import { Alert, AppState, FlatList, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { GymHome } from '@/modules/gym/screens/GymHome';
import { theme } from '@/ui/theme';
import type { Exercise, GymSession, GymSet } from '@/modules/gym/types';

const mockPush = jest.fn();
const mockHistory = jest.fn();
const mockExercises = jest.fn();
const mockWeekly = jest.fn();
const mockSessions = jest.fn();
const mockStart = jest.fn();
const mockFinish = jest.fn();
const mockCloseStale = jest.fn();
const mockRegions = jest.fn();

const mockFocusCallbacks = new Set<() => void>();
const mockFocusCallback = () => mockFocusCallbacks.forEach((callback) => callback());
jest.mock('expo-router', () => {
  const React = require('react');
  return {
    useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
    // The screen is focused on render; tests call mockFocusCallback to focus it again.
    useFocusEffect: (callback: () => void) => {
      React.useEffect(() => {
        mockFocusCallbacks.add(callback);
        const cleanup = (callback as () => void | (() => void))();
        return () => {
          mockFocusCallbacks.delete(callback);
          cleanup?.();
        };
      }, [callback]);
    },
  };
});
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/modules/gym/hooks/useRegionMap', () => ({ useRegionMap: () => mockRegions() }));
jest.mock('@/modules/gym/demos/demo', () => ({ demoFor: () => null, hasDemos: false }));
jest.mock('@/modules/gym/hooks/useGymHistory', () => ({ useGymHistory: () => mockHistory() }));
jest.mock('@/modules/gym/hooks/useExercises', () => ({ useExercises: () => mockExercises() }));
jest.mock('@/modules/gym/hooks/useWeeklyPrs', () => ({ useWeeklyPrs: () => mockWeekly() }));
jest.mock('@/modules/gym/hooks/useGymSessions', () => ({ useGymSessions: () => mockSessions() }));
jest.mock('@/modules/gym/hooks/useWorkout', () => ({
  useWorkout: () => ({ start: mockStart, finish: mockFinish, setCalories: jest.fn(), closeStale: mockCloseStale }),
}));
jest.mock('@/modules/gym/hooks/useNow', () => ({ useNow: () => new Date('2026-12-21T11:05:07.000Z') }));
jest.mock('@/core/useNow', () => ({ useNow: () => new Date() }));
jest.mock('@/core/body/useBodyMeasurements', () => ({ useBodyMeasurements: () => ({ data: [] }) }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC', weight_unit: 'kg' } }) }));

const bench: Exercise = { id: 'bench', userId: null, slug: 'bench', name: 'Bench press', equipment: 'free_weight', kind: 'weighted' };
const squat: Exercise = { id: 'squat', userId: null, slug: 'squat', name: 'Back squat', equipment: 'free_weight', kind: 'weighted' };

const aSet = (id: string, exerciseId: string, localDate: string): GymSet => ({
  id,
  sessionId: 's',
  exerciseId,
  weightKg: 100,
  reps: 5,
  isWarmup: false,
  performedAt: `${localDate}T10:00:00.000Z`,
  localDate,
  createdAt: `${localDate}T10:00:00.000Z`,
});

const openWorkout: GymSession = {
  id: 'w1',
  localDate: '2026-12-21',
  startedAt: '2026-12-21T10:00:00.000Z',
  endedAt: null,
  mode: 'manual',
  caloriesKcal: null,
  caloriesSource: null,
};

const today = new Date().toISOString().slice(0, 10);

beforeEach(() => {
  jest.clearAllMocks();
  mockExercises.mockReturnValue({ data: [bench, squat] });
  mockHistory.mockReturnValue({ data: [] });
  mockWeekly.mockReturnValue({ prs: [], ready: true });
  mockSessions.mockReturnValue({ data: [] });
  mockRegions.mockReturnValue({ data: {} });
});

const recent = () => within(screen.getByTestId('recent'));
const openPrs = () => fireEvent.press(screen.getByText('PRs this week'));
const listed = () => screen.queryAllByTestId('exercise-name').map((n) => n.props.children);

test('shows an empty week, an empty recent list and no PRs', async () => {
  await render(<GymHome />);
  expect(screen.getByText('0 sets')).toBeTruthy();
  expect(screen.getByText('0 training days')).toBeTruthy();
  expect(screen.getByText('Exercises you log will show here.')).toBeTruthy();
  expect(screen.getByText('No PRs yet this week.')).toBeTruthy();
});

test('counts the sets of the week and says what each recent exercise was last', async () => {
  mockHistory.mockReturnValue({ data: [aSet('a', 'bench', today), aSet('b', 'bench', today), aSet('c', 'squat', '2020-01-01')] });
  await render(<GymHome />);
  expect(screen.getByText('2 sets')).toBeTruthy();
  expect(recent().getByText('Today · 2 sets · 100 kg × 5')).toBeTruthy();
});

test('the assistant button opens the assistant from Gym', async () => {
  await render(<GymHome />);
  await fireEvent.press(screen.getByRole('button', { name: 'Assistant' }));
  expect(mockPush).toHaveBeenCalledWith('/assistant?from=gym');
});

test('the profile button opens Settings', async () => {
  await render(<GymHome />);
  await fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
  expect(mockPush).toHaveBeenCalledWith('/settings');
});

test('lists recent exercises and opens the log screen for one', async () => {
  mockHistory.mockReturnValue({ data: [aSet('a', 'bench', '2026-12-20'), aSet('b', 'squat', '2026-12-21')] });
  await render(<GymHome />);
  await fireEvent.press(recent().getByText('Back squat'));
  expect(mockPush).toHaveBeenCalledWith('/gym/log?exerciseId=squat');
});

test('shows weekly PRs with the exercise name', async () => {
  mockWeekly.mockReturnValue({
    ready: true,
    prs: [{ kind: 'rep_max', setId: 'a', exerciseId: 'bench', localDate: '2026-12-22', reps: 5, weightKg: 105, unit: 'kg', value: 105, previous: 100 }],
  });
  await render(<GymHome />);
  await openPrs();
  expect(screen.getByText('Bench press: New 5-rep max: 105 kg (+5 kg)')).toBeTruthy();
});

test('shows loading while PRs are not ready', async () => {
  mockWeekly.mockReturnValue({ prs: [], ready: false });
  await render(<GymHome />);
  expect(screen.getByText('Loading…')).toBeTruthy();
});

test('the buttons navigate', async () => {
  await render(<GymHome />);
  await fireEvent.press(screen.getByText('Log a set'));
  await fireEvent.press(screen.getByText('History'));
  expect(mockPush.mock.calls.map((c) => c[0])).toEqual(['/gym/log', '/gym/history']);
});

test('a recent exercise opens its log, and has no second button', async () => {
  mockHistory.mockReturnValue({ data: [aSet('a', 'bench', '2026-12-20'), aSet('b', 'squat', '2026-12-21')] });
  await render(<GymHome />);
  expect(screen.queryByText('Details')).toBeNull();
  await fireEvent.press(recent().getByText('Back squat'));
  expect(mockPush).toHaveBeenCalledWith('/gym/log?exerciseId=squat');
});

test('with no workout in progress, Start workout starts one', async () => {
  mockSessions.mockReturnValue({ data: [] });
  await render(<GymHome />);
  await fireEvent.press(screen.getByText('Start workout'));
  expect(mockStart).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Workout in progress')).toBeNull();
});

test('with a workout in progress the card replaces the Start button', async () => {
  mockSessions.mockReturnValue({ data: [openWorkout] });
  mockHistory.mockReturnValue({ data: [aSet('a', 'bench', today)] });
  await render(<GymHome />);
  expect(screen.getByText('Workout in progress')).toBeTruthy();
  expect(screen.queryByText('Start workout')).toBeNull();
});

test('Finish with sets finishes and opens the summary', async () => {
  mockSessions.mockReturnValue({ data: [openWorkout] });
  mockHistory.mockReturnValue({ data: [{ ...aSet('a', 'bench', today), sessionId: 'w1' }] });
  mockFinish.mockReturnValue({ ok: true, outcome: 'finished', session: openWorkout });
  await render(<GymHome />);
  await fireEvent.press(screen.getByText('Finish workout'));
  expect(mockFinish).toHaveBeenCalledWith('w1');
  expect(mockPush).toHaveBeenCalledWith('/gym/workout/w1');
});

test('Finish with no sets asks before discarding', async () => {
  mockSessions.mockReturnValue({ data: [openWorkout] });
  mockHistory.mockReturnValue({ data: [] });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  try {
    await render(<GymHome />);
    await fireEvent.press(screen.getByText('Finish workout'));
    expect(mockFinish).not.toHaveBeenCalled();
    expect(alert.mock.calls[0][0]).toBe('Discard workout?');
    const buttons = alert.mock.calls[0][2] as { style?: string; onPress?: () => void }[];
    buttons.find((b) => b.style === 'destructive')?.onPress?.();
    expect(mockFinish).toHaveBeenCalledWith('w1');
  } finally {
    alert.mockRestore();
  }
});

test('Body stats opens the shared screen', async () => {
  await render(<GymHome />);
  await fireEvent.press(screen.getByText('Body stats'));
  expect(mockPush).toHaveBeenCalledWith('/body-stats');
});

test('closes forgotten workouts once the data has loaded', async () => {
  mockSessions.mockReturnValue({ data: [] });
  mockHistory.mockReturnValue({ data: [] });
  await render(<GymHome />);
  expect(mockCloseStale).toHaveBeenCalledTimes(1);
});

test('waits for both caches before closing forgotten workouts', async () => {
  mockHistory.mockReturnValue({ data: undefined });
  const { rerender } = await render(<GymHome />);
  expect(mockCloseStale).not.toHaveBeenCalled();
  mockHistory.mockReturnValue({ data: [] });
  await rerender(<GymHome />);
  expect(mockCloseStale).toHaveBeenCalledTimes(1);
});

test('closes forgotten workouts again when the screen regains focus', async () => {
  await render(<GymHome />);
  await act(async () => {
    mockFocusCallback();
  });
  expect(mockCloseStale).toHaveBeenCalledTimes(2);
});

test('closes forgotten workouts when the app returns to the foreground, and stops listening on unmount', async () => {
  let onChange: (state: string) => void = () => undefined;
  const remove = jest.fn();
  // AppState is already mocked by the preset, so override a single call rather than spy and restore.
  jest.spyOn(AppState, 'addEventListener').mockImplementationOnce((_, handler) => {
    onChange = handler as (state: string) => void;
    return { remove } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
  const { unmount } = await render(<GymHome />);
  await act(async () => {
    onChange('background');
  });
  expect(mockCloseStale).toHaveBeenCalledTimes(1);
  await act(async () => {
    onChange('active');
  });
  expect(mockCloseStale).toHaveBeenCalledTimes(2);
  await unmount();
  expect(remove).toHaveBeenCalled();
});

test('the recents list omits an archived exercise', async () => {
  mockExercises.mockReturnValue({ data: [bench, { ...squat, archived: true }] });
  mockHistory.mockReturnValue({ data: [aSet('a', 'bench', '2026-12-20'), aSet('b', 'squat', '2026-12-21')] });
  await render(<GymHome />);
  expect(recent().getByText('Bench press')).toBeTruthy();
  expect(recent().queryByText('Back squat')).toBeNull();
});

test('archived exercises do not use up the five recent slots', async () => {
  const mk = (id: string, archived = false): Exercise => ({ ...bench, id, name: `Ex ${id}`, slug: id, archived });
  mockExercises.mockReturnValue({ data: [mk('1', true), mk('2'), mk('3'), mk('4'), mk('5'), mk('6'), mk('7')] });
  mockHistory.mockReturnValue({
    data: ['1', '2', '3', '4', '5', '6', '7'].map((id, i) => ({ ...aSet(`s${id}`, id, '2026-12-20'), performedAt: `2026-12-20T1${7 - i}:00:00.000Z` })),
  });
  await render(<GymHome />);
  for (const n of ['2', '3', '4', '5', '6']) expect(recent().getByText(`Ex ${n}`)).toBeTruthy();
  expect(recent().queryByText('Ex 1')).toBeNull();
  expect(recent().queryByText('Ex 7')).toBeNull();
});

test('Start workout waits for the sessions to load', async () => {
  mockSessions.mockReturnValue({ data: undefined });
  await render(<GymHome />);
  expect(screen.queryByText('Start workout')).toBeNull();
  expect(screen.getByText('Log a set')).toBeTruthy();
});

test('opens the Progress screen', async () => {
  await render(<GymHome />);
  await fireEvent.press(screen.getByText('Progress'));
  expect(mockPush).toHaveBeenCalledWith('/gym/progress');
});

test('tapping an exercise in the list opens its page', async () => {
  await render(<GymHome />);
  await fireEvent.press(screen.getByText('Bench press'));
  expect(mockPush).toHaveBeenCalledWith('/gym/exercise/bench');
});

test('search and chip together narrow the list', async () => {
  const press: Exercise = { ...bench, id: 'legpress', slug: 'leg-press', name: 'Leg press', equipment: 'machine' };
  mockExercises.mockReturnValue({ data: [bench, squat, press] });
  await render(<GymHome />);
  await fireEvent.changeText(screen.getByPlaceholderText('Search exercises'), 'press');
  expect(listed()).toEqual(['Bench press', 'Leg press']);
  await fireEvent.press(screen.getByRole('button', { name: 'Machines' }));
  expect(listed()).toEqual(['Leg press']);
});

test('with no match it says so and keeps the search field', async () => {
  await render(<GymHome />);
  await fireEvent.changeText(screen.getByPlaceholderText('Search exercises'), 'zzz');
  expect(screen.getByText('No exercises match your search.')).toBeTruthy();
  expect(screen.getByPlaceholderText('Search exercises')).toBeTruthy();
});

test('Add opens the new exercise screen', async () => {
  await render(<GymHome />);
  await fireEvent.press(screen.getByRole('button', { name: 'Add custom exercise' }));
  expect(mockPush).toHaveBeenCalledWith('/gym/exercise/new');
});

test('shows loading while the exercises load', async () => {
  mockExercises.mockReturnValue({ data: undefined });
  await render(<GymHome />);
  expect(screen.getByText('Loading exercises…')).toBeTruthy();
});

test('claims nothing about the week while the history loads', async () => {
  mockHistory.mockReturnValue({ data: undefined });
  await render(<GymHome />);
  expect(screen.queryByText('0 sets')).toBeNull();
  expect(screen.queryByText('Exercises you log will show here.')).toBeNull();
  expect(screen.queryByTestId('recent')).toBeNull();
});

// What the keyboard does cannot be run here; this covers the scroll that keeps the field and results above it.
test('focusing the search scrolls the field to the top and keeps room for it', async () => {
  const scroll = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => undefined);
  await render(<GymHome />);
  const layout = (y: number, height: number) => ({ nativeEvent: { layout: { x: 0, y, width: 390, height } } });
  await fireEvent(screen.getByTestId('list'), 'layout', layout(0, 700));
  // The keyboard makes the list shorter, which must not shrink the room below the results.
  await fireEvent(screen.getByTestId('list'), 'layout', layout(0, 400));
  await fireEvent(screen.getByTestId('search-area'), 'layout', layout(500, 88));
  await fireEvent(screen.getByPlaceholderText('Search exercises'), 'focus');
  const offset = 500 + theme.spacing.md - theme.spacing.sm;
  expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ offset }));
  await fireEvent.changeText(screen.getByPlaceholderText('Search exercises'), 'zzz');
  expect(StyleSheet.flatten(screen.getByTestId('list').props.contentContainerStyle).minHeight).toBe(offset + 700);
  scroll.mockRestore();
});
