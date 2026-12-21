import { fireEvent, render, screen } from '@testing-library/react-native';
import { GymHome } from '@/modules/gym/screens/GymHome';
import type { Exercise, GymSet } from '@/modules/gym/types';

const mockPush = jest.fn();
const mockHistory = jest.fn();
const mockExercises = jest.fn();
const mockWeekly = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/modules/gym/hooks/useGymHistory', () => ({ useGymHistory: () => mockHistory() }));
jest.mock('@/modules/gym/hooks/useExercises', () => ({ useExercises: () => mockExercises() }));
jest.mock('@/modules/gym/hooks/useWeeklyPrs', () => ({ useWeeklyPrs: () => mockWeekly() }));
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

const today = new Date().toISOString().slice(0, 10);

beforeEach(() => {
  jest.clearAllMocks();
  mockExercises.mockReturnValue({ data: [bench, squat] });
  mockHistory.mockReturnValue({ data: [] });
  mockWeekly.mockReturnValue({ prs: [], ready: true });
});

test('shows an empty state for today and for PRs', async () => {
  await render(<GymHome />);
  expect(screen.getByText('No sets logged today.')).toBeTruthy();
  expect(screen.getByText('No PRs yet this week.')).toBeTruthy();
});

test('counts today\'s sets and exercises', async () => {
  mockHistory.mockReturnValue({ data: [aSet('a', 'bench', today), aSet('b', 'bench', today), aSet('c', 'squat', today), aSet('d', 'squat', '2020-01-01')] });
  await render(<GymHome />);
  expect(screen.getByText('3 sets across 2 exercises')).toBeTruthy();
});

test('lists recent exercises and opens the log screen for one', async () => {
  mockHistory.mockReturnValue({ data: [aSet('a', 'bench', '2026-12-20'), aSet('b', 'squat', '2026-12-21')] });
  await render(<GymHome />);
  await fireEvent.press(screen.getByText('Back squat'));
  expect(mockPush).toHaveBeenCalledWith('/gym/log?exerciseId=squat');
});

test('shows weekly PRs with the exercise name', async () => {
  mockWeekly.mockReturnValue({
    ready: true,
    prs: [{ kind: 'rep_max', setId: 'a', exerciseId: 'bench', localDate: '2026-12-22', reps: 5, weightKg: 105, unit: 'kg', value: 105, previous: 100 }],
  });
  await render(<GymHome />);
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
  await fireEvent.press(screen.getByText('Browse exercises'));
  await fireEvent.press(screen.getByText('History'));
  expect(mockPush.mock.calls.map((c) => c[0])).toEqual(['/gym/log', '/gym/library', '/gym/history']);
});

test('Details on a recent exercise opens its detail page and the name still opens the log', async () => {
  mockHistory.mockReturnValue({ data: [aSet('a', 'bench', '2026-12-20'), aSet('b', 'squat', '2026-12-21')] });
  await render(<GymHome />);
  await fireEvent.press(screen.getAllByText('Details')[0]);
  expect(mockPush).toHaveBeenCalledWith('/gym/exercise/squat');
  await fireEvent.press(screen.getByText('Back squat'));
  expect(mockPush).toHaveBeenCalledWith('/gym/log?exerciseId=squat');
});
