import { Alert } from 'react-native';
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { localDateString, resolveTimeZone } from '@/core/dates';
import { ExerciseDetail } from '@/modules/gym/screens/ExerciseDetail';
import type { Exercise, GymSet } from '@/modules/gym/types';

const mockPush = jest.fn();
const mockParams = jest.fn();
const mockHistory = jest.fn();
const mockExercises = jest.fn();
const mockDismissTo = jest.fn();
const mockRegions = jest.fn();
const mockDemoFor = jest.fn();
const mockArchive = jest.fn();

jest.mock('expo-router', () => {
  const React = require('react');
  return {
    useRouter: () => ({ push: mockPush, back: jest.fn(), dismissTo: mockDismissTo }),
    useLocalSearchParams: () => mockParams(),
    useFocusEffect: (callback: () => void) => React.useEffect(callback, [callback]),
  };
});
jest.mock('@/modules/gym/hooks/useRegionMap', () => ({ useRegionMap: () => mockRegions() }));
jest.mock('@/modules/gym/demos/demo', () => ({ demoFor: (slug: string | null) => mockDemoFor(slug), hasDemos: true }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/modules/gym/hooks/useGymHistory', () => ({ useGymHistory: () => mockHistory() }));
jest.mock('@/modules/gym/hooks/useExercises', () => ({ useExercises: () => mockExercises() }));
jest.mock('@/modules/gym/hooks/useCustomExercise', () => ({ useCustomExercise: () => ({ archive: mockArchive }) }));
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
  mockRegions.mockReturnValue({ data: undefined });
  mockDemoFor.mockReturnValue(null);
});

test('weighted exercise shows the best estimated 1RM, the rep-max table and recent sets', async () => {
  mockParams.mockReturnValue({ id: 'bench' });
  mockHistory.mockReturnValue({ data: [aSet('a', 'bench', 100, 5, 20), aSet('b', 'bench', 90, 8, 21)] });
  await render(<ExerciseDetail />);
  expect(screen.getByText('Bench press')).toBeTruthy();
  const records = within(screen.getByTestId('records'));
  expect(records.getByText('Est. 1RM')).toBeTruthy();
  expect(records.getByText('116.7 kg')).toBeTruthy();
  expect(screen.queryByText('5 reps: 100 kg')).toBeNull();
  await fireEvent.press(screen.getByText('Rep maxes'));
  expect(screen.getByText('5 reps: 100 kg')).toBeTruthy();
  expect(screen.getByText('8 reps: 90 kg')).toBeTruthy();
  expect(within(screen.getByTestId('recent-sets')).getByText('90 kg × 8')).toBeTruthy();
});

test('bodyweight exercise shows the best reps', async () => {
  mockParams.mockReturnValue({ id: 'pull' });
  mockHistory.mockReturnValue({ data: [aSet('a', 'pull', null, 8, 20), aSet('b', 'pull', null, 11, 21)] });
  await render(<ExerciseDetail />);
  const records = within(screen.getByTestId('records'));
  expect(records.getByText('Best reps')).toBeTruthy();
  expect(records.getByText('11')).toBeTruthy();
  expect(records.queryByText('Est. 1RM')).toBeNull();
  expect(records.queryByText('Heaviest set')).toBeNull();
  expect(screen.queryByText('Rep maxes')).toBeNull();
  expect(within(screen.getByTestId('recent-sets')).getByText('11 reps')).toBeTruthy();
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

test('a custom exercise offers Edit and Archive; Archive asks first', async () => {
  const mine: Exercise = { id: 'mine', userId: 'u1', slug: null, name: 'Cable pullover', equipment: 'cable', kind: 'weighted', archived: false };
  mockExercises.mockReturnValue({ data: [mine] });
  mockParams.mockReturnValue({ id: 'mine' });
  mockHistory.mockReturnValue({ data: [] });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  try {
    await render(<ExerciseDetail />);
    await fireEvent.press(screen.getByText('Edit exercise'));
    expect(mockPush).toHaveBeenCalledWith('/gym/exercise/new?exerciseId=mine');
    await fireEvent.press(screen.getByText('Archive exercise'));
    expect(mockArchive).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2] as { style?: string; onPress?: () => void }[];
    buttons.find((b) => b.style === 'destructive')?.onPress?.();
    expect(mockArchive).toHaveBeenCalledWith('mine');
    expect(mockDismissTo).toHaveBeenCalledWith('/gym');
  } finally {
    alert.mockRestore();
  }
});

test('built-in exercises have no Edit or Archive, and an archived one is labelled', async () => {
  mockParams.mockReturnValue({ id: 'bench' });
  mockHistory.mockReturnValue({ data: [] });
  await render(<ExerciseDetail />);
  expect(screen.queryByText('Edit exercise')).toBeNull();
  expect(screen.queryByText('Archive exercise')).toBeNull();
  const archived: Exercise = { id: 'old', userId: 'u1', slug: null, name: 'Old', equipment: 'cable', kind: 'weighted', archived: true };
  mockExercises.mockReturnValue({ data: [archived] });
  mockParams.mockReturnValue({ id: 'old' });
  await screen.unmount();
  await render(<ExerciseDetail />);
  expect(screen.getByText('Archived')).toBeTruthy();
  expect(screen.queryByText('Archive exercise')).toBeNull();
});

test('an archived exercise offers no Log a set button', async () => {
  mockExercises.mockReturnValue({ data: [{ ...bench, archived: true }] });
  mockParams.mockReturnValue({ id: 'bench' });
  mockHistory.mockReturnValue({ data: [] });
  await render(<ExerciseDetail />);
  expect(screen.getByText('Archived')).toBeTruthy();
  expect(screen.queryByText('Log a set')).toBeNull();
});

test('charts the estimated 1RM per day', async () => {
  mockParams.mockReturnValue({ id: 'bench' });
  mockHistory.mockReturnValue({ data: [aSet('a', 'bench', 100, 1, 1), aSet('b', 'bench', 110, 1, 15)] });
  await render(<ExerciseDetail />);
  expect(screen.getByLabelText('Estimated 1RM rose from 100 kg to 110 kg over 2 weeks')).toBeTruthy();
});

test('charts best reps for a bodyweight exercise and asks for more with one day', async () => {
  mockParams.mockReturnValue({ id: 'pull' });
  mockHistory.mockReturnValue({ data: [aSet('a', 'pull', null, 8, 20)] });
  await render(<ExerciseDetail />);
  expect(screen.getByText('Best reps per day')).toBeTruthy();
  expect(screen.getByText('Log a few more sets to see a trend')).toBeTruthy();
});

test('shows no empty-state text while the history has not loaded', async () => {
  mockParams.mockReturnValue({ id: 'bench' });
  mockHistory.mockReturnValue({ data: undefined });
  await render(<ExerciseDetail />);
  expect(screen.getByText('Loading…')).toBeTruthy();
  expect(screen.queryByText('No sets logged for this exercise yet.')).toBeNull();
  expect(screen.queryByText('Log a few more sets to see a trend')).toBeNull();
});

test('shows the muscle tags, most involved first', async () => {
  mockRegions.mockReturnValue({
    data: {
      bench: [
        { region: 'chest', weight: 1 },
        { region: 'triceps', weight: 0.7 },
        { region: 'front_delts', weight: 0.4 },
      ],
    },
  });
  mockParams.mockReturnValue({ id: 'bench' });
  mockHistory.mockReturnValue({ data: [] });
  await render(<ExerciseDetail />);
  const tags = within(screen.getByLabelText('Muscles: Chest, Triceps, Front delts'));
  expect(tags.getAllByText(/./).map((t) => t.props.children)).toEqual(['Chest', 'Triceps', 'Front delts']);
});

test('a custom exercise has no demo and no image credit', async () => {
  const mine: Exercise = { id: 'mine', userId: 'u1', slug: null, name: 'Cable pullover', equipment: 'cable', kind: 'weighted' };
  mockExercises.mockReturnValue({ data: [mine] });
  mockParams.mockReturnValue({ id: 'mine' });
  mockHistory.mockReturnValue({ data: [] });
  await render(<ExerciseDetail />);
  expect(screen.getByText('No demo yet')).toBeTruthy();
  expect(screen.queryByRole('link')).toBeNull();
});

test('an exercise with a demo shows it with the image credit', async () => {
  mockDemoFor.mockReturnValue({ start: 1, peak: 2 });
  mockParams.mockReturnValue({ id: 'bench' });
  mockHistory.mockReturnValue({ data: [] });
  await render(<ExerciseDetail />);
  expect(mockDemoFor).toHaveBeenCalledWith('bench');
  expect(screen.getByLabelText('Bench press, start and peak positions')).toBeTruthy();
  expect(screen.getByRole('link')).toBeTruthy();
});

test('Records shows the heaviest working set', async () => {
  mockParams.mockReturnValue({ id: 'bench' });
  mockHistory.mockReturnValue({ data: [aSet('a', 'bench', 100, 5, 20), aSet('b', 'bench', 90, 8, 21)] });
  await render(<ExerciseDetail />);
  const records = within(screen.getByTestId('records'));
  expect(records.getByText('Heaviest set')).toBeTruthy();
  expect(records.getByText('100 kg × 5')).toBeTruthy();
});

test('a bodyweight exercise with added weight also shows the heaviest set', async () => {
  mockParams.mockReturnValue({ id: 'pull' });
  mockHistory.mockReturnValue({ data: [aSet('a', 'pull', null, 8, 20), aSet('b', 'pull', 10, 5, 21)] });
  await render(<ExerciseDetail />);
  const records = within(screen.getByTestId('records'));
  expect(records.getByText('8')).toBeTruthy();
  expect(records.getByText('10 kg × 5')).toBeTruthy();
  await fireEvent.press(screen.getByText('Rep maxes'));
  expect(screen.getByText('5 reps: 10 kg')).toBeTruthy();
});

test('a set dated today reads Today', async () => {
  const today = localDateString(new Date(), resolveTimeZone(undefined));
  mockParams.mockReturnValue({ id: 'bench' });
  mockHistory.mockReturnValue({ data: [{ ...aSet('a', 'bench', 100, 5, 20), localDate: today }] });
  await render(<ExerciseDetail />);
  expect(within(screen.getByTestId('recent-sets')).getByText('Today')).toBeTruthy();
});

test('warm-ups are marked, and alone they give no Records heading', async () => {
  mockParams.mockReturnValue({ id: 'bench' });
  mockHistory.mockReturnValue({ data: [{ ...aSet('a', 'bench', 40, 10, 20), isWarmup: true }] });
  await render(<ExerciseDetail />);
  expect(screen.getByText('Warm-up · 40 kg × 10')).toBeTruthy();
  expect(screen.queryByText('Records')).toBeNull();
});
