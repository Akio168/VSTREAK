import { fireEvent, render, screen } from '@testing-library/react-native';
import { ExerciseDetail } from '@/modules/gym/screens/ExerciseDetail';
import type { Exercise, GymSet } from '@/modules/gym/types';

const mockPush = jest.fn();
const mockParams = jest.fn();
const mockHistory = jest.fn();
const mockExercises = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  useLocalSearchParams: () => mockParams(),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/modules/gym/hooks/useGymHistory', () => ({ useGymHistory: () => mockHistory() }));
jest.mock('@/modules/gym/hooks/useExercises', () => ({ useExercises: () => mockExercises() }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { weight_unit: 'kg' } }) }));

const bench: Exercise = { id: 'bench', userId: null, slug: 'bench', name: 'Bench press', equipment: 'free_weight', kind: 'weighted' };
const pullUp: Exercise = { id: 'pull', userId: null, slug: 'pull', name: 'Pull-up', equipment: 'bodyweight', kind: 'bodyweight' };

const aSet = (id: string, exerciseId: string, weightKg: number | null, reps: number, day: number): GymSet => ({
  id,
  sessionId: 's',
  exerciseId,
  weightKg,
  reps,
  isWarmup: false,
  performedAt: `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`,
  localDate: `2026-12-${String(day).padStart(2, '0')}`,
  createdAt: `2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockExercises.mockReturnValue({ data: [bench, pullUp] });
});

test('weighted exercise shows the best estimated 1RM, the rep-max table and recent sets', async () => {
  mockParams.mockReturnValue({ id: 'bench' });
  mockHistory.mockReturnValue({ data: [aSet('a', 'bench', 100, 5, 20), aSet('b', 'bench', 90, 8, 21)] });
  await render(<ExerciseDetail />);
  expect(screen.getByText('Bench press')).toBeTruthy();
  expect(screen.getByText('Best estimated 1RM: 116.7 kg')).toBeTruthy();
  expect(screen.getByText('5 reps: 100 kg')).toBeTruthy();
  expect(screen.getByText('8 reps: 90 kg')).toBeTruthy();
  expect(screen.getByText('90 kg × 8')).toBeTruthy();
});

test('bodyweight exercise shows the best reps', async () => {
  mockParams.mockReturnValue({ id: 'pull' });
  mockHistory.mockReturnValue({ data: [aSet('a', 'pull', null, 8, 20), aSet('b', 'pull', null, 11, 21)] });
  await render(<ExerciseDetail />);
  expect(screen.getByText('Best reps: 11')).toBeTruthy();
  expect(screen.getByText('11 reps')).toBeTruthy();
});

test('shows an empty state when the exercise has no sets, and the log button opens the screen for it', async () => {
  mockParams.mockReturnValue({ id: 'bench' });
  mockHistory.mockReturnValue({ data: [] });
  await render(<ExerciseDetail />);
  expect(screen.getByText('No sets logged for this exercise yet.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Log a set'));
  expect(mockPush).toHaveBeenCalledWith('/gym/log?exerciseId=bench');
});

test('an unknown exercise shows a not found message', async () => {
  mockParams.mockReturnValue({ id: 'nope' });
  mockHistory.mockReturnValue({ data: [] });
  await render(<ExerciseDetail />);
  expect(screen.getByText('Exercise not found.')).toBeTruthy();
});

test('shows Loading while the exercises have not loaded', async () => {
  mockParams.mockReturnValue({ id: 'bench' });
  mockExercises.mockReturnValue({ data: undefined });
  mockHistory.mockReturnValue({ data: [] });
  await render(<ExerciseDetail />);
  expect(screen.getByText('Loading…')).toBeTruthy();
  expect(screen.queryByText('Exercise not found.')).toBeNull();
});

test('says so when the exercise does not exist', async () => {
  mockParams.mockReturnValue({ id: 'missing' });
  mockHistory.mockReturnValue({ data: [] });
  await render(<ExerciseDetail />);
  expect(screen.getByText('Exercise not found.')).toBeTruthy();
});
