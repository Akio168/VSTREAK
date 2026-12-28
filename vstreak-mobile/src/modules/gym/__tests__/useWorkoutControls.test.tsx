import { Alert } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { useWorkoutControls } from '@/modules/gym/hooks/useWorkoutControls';
import type { GymSession, GymSet } from '@/modules/gym/types';

const mockPush = jest.fn();
const mockHistory = jest.fn();
const mockSessions = jest.fn();
const mockStart = jest.fn();
const mockFinish = jest.fn();
const mockCloseStale = jest.fn();

jest.mock('expo-router', () => {
  const React = require('react');
  return {
    useRouter: () => ({ push: mockPush }),
    useFocusEffect: (callback: () => void) => React.useEffect(callback, [callback]),
  };
});
jest.mock('@/modules/gym/hooks/useGymHistory', () => ({ useGymHistory: () => mockHistory() }));
jest.mock('@/modules/gym/hooks/useGymSessions', () => ({ useGymSessions: () => mockSessions() }));
jest.mock('@/modules/gym/hooks/useWorkout', () => ({
  useWorkout: () => ({ start: mockStart, finish: mockFinish, setCalories: jest.fn(), closeStale: mockCloseStale }),
}));

const openWorkout: GymSession = {
  id: 'w1',
  localDate: '2026-12-21',
  startedAt: '2026-12-21T10:00:00.000Z',
  endedAt: null,
  mode: 'manual',
  caloriesKcal: null,
  caloriesSource: null,
};

const workoutSet: GymSet = {
  id: 'a',
  sessionId: 'w1',
  exerciseId: 'bench',
  weightKg: 100,
  reps: 5,
  isWarmup: false,
  performedAt: '2026-12-21T10:05:00.000Z',
  localDate: '2026-12-21',
  createdAt: '2026-12-21T10:05:00.000Z',
};

let alert: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  mockHistory.mockReturnValue({ data: [workoutSet] });
  mockSessions.mockReturnValue({ data: [openWorkout] });
  mockFinish.mockReturnValue({ ok: true, outcome: 'finished', session: openWorkout });
});
afterEach(() => alert.mockRestore());

async function controls(options?: { fromOtherTab?: boolean }) {
  const { result } = await renderHook(() => useWorkoutControls(options));
  return result;
}

test('active is undefined while the sessions load', async () => {
  mockSessions.mockReturnValue({ data: undefined });
  expect((await controls()).current.active).toBeUndefined();
});

test('active is null with no workout in progress and the session with one', async () => {
  mockSessions.mockReturnValue({ data: [] });
  expect((await controls()).current.active).toBeNull();
  mockSessions.mockReturnValue({ data: [openWorkout] });
  expect((await controls()).current.active).toEqual(openWorkout);
});

test('start starts a workout and closes forgotten ones on the way in', async () => {
  const result = await controls();
  expect(mockCloseStale).toHaveBeenCalledTimes(1);
  await act(async () => result.current.start());
  expect(mockStart).toHaveBeenCalledTimes(1);
});

test('inside the gym stack, logging and finishing push the path only', async () => {
  const result = await controls();
  await act(async () => result.current.logSet());
  await act(async () => result.current.finish());
  expect(mockFinish).toHaveBeenCalledWith('w1');
  expect(mockPush.mock.calls).toEqual([['/gym/log'], ['/gym/workout/w1']]);
});

test('from another tab, both pushes keep the Gym list underneath', async () => {
  const result = await controls({ fromOtherTab: true });
  await act(async () => result.current.logSet());
  await act(async () => result.current.finish());
  expect(mockPush.mock.calls).toEqual([
    ['/gym/log', { withAnchor: true }],
    ['/gym/workout/w1', { withAnchor: true }],
  ]);
});

test('finishing an empty workout asks first, and discarding opens nothing', async () => {
  mockHistory.mockReturnValue({ data: [] });
  mockFinish.mockReturnValue({ ok: true, outcome: 'discarded' });
  const result = await controls();
  await act(async () => result.current.finish());
  expect(mockFinish).not.toHaveBeenCalled();
  expect(alert.mock.calls[0][0]).toBe('Discard workout?');
  const buttons = alert.mock.calls[0][2] as { style?: string; onPress?: () => void }[];
  buttons.find((b) => b.style === 'destructive')?.onPress?.();
  expect(mockFinish).toHaveBeenCalledWith('w1');
  expect(mockPush).not.toHaveBeenCalled();
});

test('finish does nothing without a workout in progress', async () => {
  mockSessions.mockReturnValue({ data: [] });
  const result = await controls();
  await act(async () => result.current.finish());
  expect(mockFinish).not.toHaveBeenCalled();
  expect(alert).not.toHaveBeenCalled();
  expect(mockPush).not.toHaveBeenCalled();
});

test('a failed finish opens nothing', async () => {
  mockFinish.mockReturnValue({ ok: false, message: 'Workout not found.' });
  const result = await controls();
  await act(async () => result.current.finish());
  expect(mockPush).not.toHaveBeenCalled();
});
