import { fireEvent, render, screen } from '@testing-library/react-native';
import { Library } from '@/modules/gym/screens/Library';
import type { Exercise } from '@/modules/gym/types';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockExercises = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace, push: mockPush, back: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/modules/gym/hooks/useExercises', () => ({ useExercises: () => mockExercises() }));
jest.mock('@/modules/gym/hooks/useRegionMap', () => ({
  useRegionMap: () => ({ data: { '2': [{ region: 'quads', weight: 1 }, { region: 'glutes', weight: 0.5 }] } }),
}));
jest.mock('@/modules/gym/demos/demo', () => ({ demoFor: () => null, hasDemos: false }));

const ex = (id: string, name: string, equipment: Exercise['equipment'] = 'free_weight'): Exercise => ({
  id,
  userId: null,
  slug: id,
  name,
  equipment,
  kind: 'weighted',
});

beforeEach(() => {
  jest.clearAllMocks();
  mockExercises.mockReturnValue({ data: [ex('1', 'Back squat'), ex('2', 'Leg press', 'machine'), ex('3', 'Bench press')] });
});

test('lists exercises sorted by name with their muscles', async () => {
  await render(<Library />);
  const names = screen.getAllByTestId('exercise-name').map((n) => n.props.children);
  expect(names).toEqual(['Back squat', 'Bench press', 'Leg press']);
  expect(screen.getByText('Quads, Glutes')).toBeTruthy();
});

test('typing in the search box filters the list', async () => {
  await render(<Library />);
  await fireEvent.changeText(screen.getByPlaceholderText('Search exercises'), 'press');
  const names = screen.getAllByTestId('exercise-name').map((n) => n.props.children);
  expect(names).toEqual(['Bench press', 'Leg press']);
});

test('shows a message when nothing matches', async () => {
  await render(<Library />);
  await fireEvent.changeText(screen.getByPlaceholderText('Search exercises'), 'zzz');
  expect(screen.getByText('No exercises match your search.')).toBeTruthy();
});

test('tapping an exercise opens the log screen for it', async () => {
  await render(<Library />);
  await fireEvent.press(screen.getByText('Leg press'));
  expect(mockReplace).toHaveBeenCalledWith('/gym/log?exerciseId=2');
});

test('shows a loading line until exercises arrive', async () => {
  mockExercises.mockReturnValue({ data: undefined });
  await render(<Library />);
  expect(screen.getByText('Loading exercises…')).toBeTruthy();
});

test('an archived exercise is not listed', async () => {
  mockExercises.mockReturnValue({ data: [ex('1', 'Back squat'), { ...ex('2', 'Old curl'), archived: true }] });
  await render(<Library />);
  expect(screen.getAllByTestId('exercise-name').map((n) => n.props.children)).toEqual(['Back squat']);
  expect(screen.queryByText('Old curl')).toBeNull();
});

test('Add custom exercise opens the new exercise screen', async () => {
  await render(<Library />);
  await fireEvent.press(screen.getByText('Add custom exercise'));
  expect(mockPush).toHaveBeenCalledWith('/gym/exercise/new');
});
