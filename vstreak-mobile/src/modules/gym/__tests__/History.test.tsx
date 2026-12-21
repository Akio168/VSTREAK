import { Alert } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { History } from '@/modules/gym/screens/History';
import type { Exercise, GymSession, GymSet } from '@/modules/gym/types';

const mockPush = jest.fn();
const mockDeleteSet = jest.fn();
const mockHistory = jest.fn();
const mockSessions = jest.fn();
const mockExercises = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/modules/gym/hooks/useGymHistory', () => ({ useGymHistory: () => mockHistory() }));
jest.mock('@/modules/gym/hooks/useGymSessions', () => ({ useGymSessions: () => mockSessions() }));
jest.mock('@/modules/gym/hooks/useExercises', () => ({ useExercises: () => mockExercises() }));
jest.mock('@/modules/gym/hooks/useSetActions', () => ({ useSetActions: () => ({ editSet: jest.fn(), deleteSet: mockDeleteSet }) }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC', weight_unit: 'kg' } }) }));

const bench: Exercise = { id: 'bench', userId: null, slug: 'bench', name: 'Bench press', equipment: 'free_weight', kind: 'weighted' };
const session: GymSession = {
  id: 's1',
  localDate: '2026-12-22',
  startedAt: '2026-12-22T10:00:00.000Z',
  endedAt: '2026-12-22T10:30:00.000Z',
  mode: 'auto',
  caloriesKcal: null,
  caloriesSource: null,
};
const aSet = (id: string, over: Partial<GymSet> = {}): GymSet => ({
  id,
  sessionId: 's1',
  exerciseId: 'bench',
  weightKg: 100,
  reps: 5,
  isWarmup: false,
  performedAt: '2026-12-22T10:00:00.000Z',
  localDate: '2026-12-22',
  createdAt: '2026-12-22T10:00:00.000Z',
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockExercises.mockReturnValue({ data: [bench] });
  mockSessions.mockReturnValue({ data: [session] });
  mockHistory.mockReturnValue({ data: [aSet('a'), aSet('b', { weightKg: 60, reps: 8, isWarmup: true, performedAt: '2026-12-22T09:55:00.000Z' })] });
});

test('shows an empty state with no workouts', async () => {
  mockHistory.mockReturnValue({ data: [] });
  await render(<History />);
  expect(screen.getByText('No workouts yet. Log your first set.')).toBeTruthy();
});

test('shows the session date, the exercise and its sets with a warm-up tag', async () => {
  await render(<History />);
  expect(screen.getByText('2026-12-22')).toBeTruthy();
  expect(screen.getByText('Bench press')).toBeTruthy();
  expect(screen.getByText('100 kg × 5')).toBeTruthy();
  expect(screen.getByText('60 kg × 8')).toBeTruthy();
  expect(screen.getByText('Warm-up')).toBeTruthy();
});

test('Edit opens the log screen in edit mode for that set', async () => {
  await render(<History />);
  await fireEvent.press(screen.getAllByText('Edit')[1]);
  expect(mockPush).toHaveBeenCalledWith('/gym/log?setId=a');
});

test('Delete asks for confirmation, then removes that set', async () => {
  const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  try {
    await render(<History />);
    await fireEvent.press(screen.getAllByText('Delete')[1]);
    expect(mockDeleteSet).not.toHaveBeenCalled();
    expect(alertSpy).toHaveBeenCalledTimes(1);
    expect(alertSpy.mock.calls[0][0]).toBe('Delete set?');
    expect(alertSpy.mock.calls[0][1]).toBe('100 kg × 5');
    const buttons = alertSpy.mock.calls[0][2] ?? [];
    buttons.find((b) => b.style === 'cancel')?.onPress?.();
    expect(mockDeleteSet).not.toHaveBeenCalled();
    buttons.find((b) => b.style === 'destructive')?.onPress?.();
    expect(mockDeleteSet).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
  } finally {
    alertSpy.mockRestore();
  }
});

test('pressing the exercise name opens its detail page', async () => {
  await render(<History />);
  await fireEvent.press(screen.getByText('Bench press'));
  expect(mockPush).toHaveBeenCalledWith('/gym/exercise/bench');
});

test('the session date opens the workout summary', async () => {
  await render(<History />);
  await fireEvent.press(screen.getByText('2026-12-22'));
  expect(mockPush).toHaveBeenCalledWith('/gym/workout/s1');
});
