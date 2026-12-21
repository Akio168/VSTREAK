import { fireEvent, render, screen } from '@testing-library/react-native';
import { WorkoutSummary } from '@/modules/gym/screens/WorkoutSummary';
import type { BodyMeasurement } from '@/core/body/types';
import type { Exercise, GymSession, GymSet } from '@/modules/gym/types';

const mockPush = jest.fn();
const mockParams = jest.fn();
const mockSessions = jest.fn();
const mockHistory = jest.fn();
const mockExercises = jest.fn();
const mockMeasurements = jest.fn();
const mockSetCalories = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => mockParams(),
  useFocusEffect: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/modules/gym/hooks/useGymSessions', () => ({ useGymSessions: () => mockSessions() }));
jest.mock('@/modules/gym/hooks/useGymHistory', () => ({ useGymHistory: () => mockHistory() }));
jest.mock('@/modules/gym/hooks/useExercises', () => ({ useExercises: () => mockExercises() }));
jest.mock('@/core/body/useBodyMeasurements', () => ({ useBodyMeasurements: () => mockMeasurements() }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC', weight_unit: 'kg' } }) }));
jest.mock('@/modules/gym/hooks/useWorkout', () => ({
  useWorkout: () => ({ start: jest.fn(), finish: jest.fn(), setCalories: mockSetCalories, closeStale: jest.fn() }),
}));
jest.mock('@/modules/gym/hooks/useNow', () => ({ useNow: () => new Date('2026-12-21T13:00:00.000Z') }));

const bench: Exercise = { id: 'bench', userId: null, slug: 'bench', name: 'Bench press', equipment: 'free_weight', kind: 'weighted' };
const custom: Exercise = { id: 'custom', userId: 'u1', slug: null, name: 'Old machine', equipment: 'machine', kind: 'weighted', archived: true };

const finished: GymSession = {
  id: 'w1',
  localDate: '2026-12-21',
  startedAt: '2026-12-21T10:00:00.000Z',
  endedAt: '2026-12-21T11:00:00.000Z',
  mode: 'manual',
  caloriesKcal: null,
  caloriesSource: null,
};

const aSet = (id: string, exerciseId: string, weightKg: number | null, reps: number, at: string, over: Partial<GymSet> = {}): GymSet => ({
  id,
  sessionId: 'w1',
  exerciseId,
  weightKg,
  reps,
  isWarmup: false,
  performedAt: at,
  localDate: '2026-12-21',
  createdAt: at,
  ...over,
});

const measurement: BodyMeasurement = { id: 'm1', measuredAt: '2026-12-20T08:00:00.000Z', localDate: '2026-12-20', weightKg: 80 };

beforeEach(() => {
  jest.clearAllMocks();
  mockParams.mockReturnValue({ id: 'w1' });
  mockSessions.mockReturnValue({ data: [finished] });
  mockExercises.mockReturnValue({ data: [bench, custom] });
  mockMeasurements.mockReturnValue({ data: [measurement] });
  mockSetCalories.mockReturnValue(null);
  mockHistory.mockReturnValue({
    data: [
      aSet('s0', 'bench', 95, 5, '2026-12-14T10:00:00.000Z', { sessionId: 'old', localDate: '2026-12-14' }),
      aSet('s1', 'bench', 100, 5, '2026-12-21T10:10:00.000Z'),
      aSet('s2', 'custom', 50, 10, '2026-12-21T10:20:00.000Z'),
      aSet('wu', 'bench', 60, 8, '2026-12-21T10:05:00.000Z', { isWarmup: true }),
    ],
  });
});

test('shows duration, volume, set counts and the exercises', async () => {
  await render(<WorkoutSummary />);
  expect(screen.getByText('1:00:00')).toBeTruthy();
  expect(screen.getByText('1000 kg')).toBeTruthy();
  expect(screen.getByText('Working sets: 2')).toBeTruthy();
  expect(screen.getByText('Warm-up sets: 1')).toBeTruthy();
  expect(screen.getByText('Exercises: 2')).toBeTruthy();
});

test('resolves the name of an archived exercise in the set list', async () => {
  await render(<WorkoutSummary />);
  expect(screen.getByText('Old machine')).toBeTruthy();
});

test('lists the PRs set in this workout', async () => {
  await render(<WorkoutSummary />);
  expect(screen.getByText(/^Bench press: New estimated 1RM/)).toBeTruthy();
});

test('shows the derived estimate as approximate', async () => {
  await render(<WorkoutSummary />);
  expect(screen.getByText('280 kcal (approximate)')).toBeTruthy();
});

test('asks for a bodyweight when none is on file, and links to the body stats screen', async () => {
  mockMeasurements.mockReturnValue({ data: [] });
  await render(<WorkoutSummary />);
  expect(screen.getByText('Add your bodyweight to see calories.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Body stats'));
  expect(mockPush).toHaveBeenCalledWith('/body-stats');
});

test('a manual value is shown without the approximate label and can be reset', async () => {
  mockSessions.mockReturnValue({ data: [{ ...finished, caloriesKcal: 450, caloriesSource: 'manual' }] });
  await render(<WorkoutSummary />);
  expect(screen.getByText('450 kcal')).toBeTruthy();
  await fireEvent.press(screen.getByText('Use estimate'));
  expect(mockSetCalories).toHaveBeenCalledWith('w1', null);
});

test('saving calories validates and stores the number', async () => {
  await render(<WorkoutSummary />);
  await fireEvent.changeText(screen.getByLabelText('Calories (kcal)'), '99999');
  mockSetCalories.mockReturnValueOnce('Calories must be between 0 and 20000.');
  await fireEvent.press(screen.getByText('Save calories'));
  expect(screen.getByText('Calories must be between 0 and 20000.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Calories (kcal)'), '450');
  await fireEvent.press(screen.getByText('Save calories'));
  expect(mockSetCalories).toHaveBeenLastCalledWith('w1', 450);
});

test('an open workout is marked in progress', async () => {
  mockSessions.mockReturnValue({ data: [{ ...finished, endedAt: null }] });
  await render(<WorkoutSummary />);
  expect(screen.getByText('In progress')).toBeTruthy();
});

test('loading and not-found states', async () => {
  mockSessions.mockReturnValue({ data: undefined });
  const { rerender } = await render(<WorkoutSummary />);
  expect(screen.getByText('Loading…')).toBeTruthy();
  mockSessions.mockReturnValue({ data: [] });
  await rerender(<WorkoutSummary />);
  expect(screen.getByText('Workout not found.')).toBeTruthy();
});
