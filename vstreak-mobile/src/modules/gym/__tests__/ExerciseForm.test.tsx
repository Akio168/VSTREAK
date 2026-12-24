import { fireEvent, render, screen } from '@testing-library/react-native';
import { ExerciseForm } from '@/modules/gym/screens/ExerciseForm';
import type { Exercise } from '@/modules/gym/types';

const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockParams = jest.fn();
const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockExercises = jest.fn();
const mockRegions = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, back: mockBack, push: jest.fn() }),
  useLocalSearchParams: () => mockParams(),
  Stack: { Screen: () => null },
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/modules/gym/hooks/useExercises', () => ({ useExercises: () => mockExercises() }));
jest.mock('@/modules/gym/hooks/useExerciseRegions', () => ({ useExerciseRegions: () => mockRegions() }));
jest.mock('@/modules/gym/hooks/useCustomExercise', () => ({
  useCustomExercise: () => ({ create: mockCreate, update: mockUpdate, archive: jest.fn() }),
}));

const mine: Exercise = { id: 'mine', userId: 'u1', slug: null, name: 'Cable pullover', equipment: 'cable', kind: 'weighted', archived: false };
const builtIn: Exercise = { id: 'bench', userId: null, slug: 'bench', name: 'Bench press', equipment: 'free_weight', kind: 'weighted' };

beforeEach(() => {
  jest.clearAllMocks();
  mockParams.mockReturnValue({});
  mockExercises.mockReturnValue({ data: [builtIn, mine] });
  mockRegions.mockReturnValue({ data: undefined });
  mockCreate.mockReturnValue({ ok: true, id: 'new-id' });
  mockUpdate.mockReturnValue({ ok: true });
});

test('cycling a region shows its level, and saving creates the exercise', async () => {
  await render(<ExerciseForm />);
  expect(screen.getByText('New exercise')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Landmine press');
  await fireEvent.press(screen.getByText('Chest'));
  expect(screen.getByTestId('level-chest').props.children).toBe('Main');
  await fireEvent.press(screen.getByText('Triceps'));
  await fireEvent.press(screen.getByText('Triceps'));
  expect(screen.getByTestId('level-triceps').props.children).toBe('Light');
  await fireEvent.press(screen.getByText('Machine'));
  await fireEvent.press(screen.getByText('Create exercise'));
  expect(mockCreate).toHaveBeenCalledWith({
    name: 'Landmine press',
    equipment: 'machine',
    kind: 'weighted',
    selection: { chest: 'strong', triceps: 'light' },
  });
  expect(mockReplace).toHaveBeenCalledWith('/gym/exercise/new-id');
});

test('a failed validation shows the message and stays on the form', async () => {
  mockCreate.mockReturnValue({ ok: false, message: 'Choose one main muscle region.' });
  await render(<ExerciseForm />);
  await fireEvent.changeText(screen.getByLabelText('Name'), 'X');
  await fireEvent.press(screen.getByText('Create exercise'));
  expect(screen.getByText('Choose one main muscle region.')).toBeTruthy();
  expect(mockReplace).not.toHaveBeenCalled();
});

test('the kind can be chosen when creating', async () => {
  await render(<ExerciseForm />);
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Dips');
  await fireEvent.press(screen.getByText('Bodyweight (reps)'));
  await fireEvent.press(screen.getByText('Chest'));
  await fireEvent.press(screen.getByText('Create exercise'));
  expect(mockCreate).toHaveBeenCalledWith(expect.objectContaining({ kind: 'bodyweight' }));
});

test('edit mode prefills once, locks the kind, and saves with update', async () => {
  mockParams.mockReturnValue({ exerciseId: 'mine' });
  mockRegions.mockReturnValue({ data: [{ region: 'lats', weight: 1 }, { region: 'biceps', weight: 0.5 }] });
  await render(<ExerciseForm />);
  expect(screen.getByText('Edit exercise')).toBeTruthy();
  expect(screen.getByLabelText('Name').props.value).toBe('Cable pullover');
  expect(screen.getByTestId('level-lats').props.children).toBe('Main');
  expect(screen.getByTestId('level-biceps').props.children).toBe('Medium');
  expect(screen.getByText('The type cannot be changed after creation.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Bodyweight (reps)'));
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Cable pullover v2');
  await fireEvent.press(screen.getByText('Save changes'));
  expect(mockUpdate).toHaveBeenCalledWith('mine', {
    name: 'Cable pullover v2',
    equipment: 'cable',
    selection: { lats: 'main', biceps: 'medium' },
  });
  expect(mockBack).toHaveBeenCalled();
});

test('edit mode for a built-in, unknown or archived exercise shows not found; loading shows loading', async () => {
  mockParams.mockReturnValue({ exerciseId: 'bench' });
  const { rerender } = await render(<ExerciseForm />);
  expect(screen.getByText('Exercise not found.')).toBeTruthy();
  mockExercises.mockReturnValue({ data: undefined });
  await rerender(<ExerciseForm />);
  expect(screen.getByText('Loading…')).toBeTruthy();
});

test('edit mode waits for the regions, then prefills once without overwriting typed text', async () => {
  mockParams.mockReturnValue({ exerciseId: 'mine' });
  mockRegions.mockReturnValue({ data: undefined });
  const { rerender } = await render(<ExerciseForm />);
  expect(screen.getByText('Loading…')).toBeTruthy();
  expect(screen.queryByText('Save changes')).toBeNull();
  mockRegions.mockReturnValue({ data: [{ region: 'lats', weight: 1 }] });
  await rerender(<ExerciseForm />);
  expect(screen.getByLabelText('Name').props.value).toBe('Cable pullover');
  expect(screen.getByTestId('level-lats').props.children).toBe('Main');
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Typed');
  mockRegions.mockReturnValue({ data: [{ region: 'lats', weight: 1 }, { region: 'chest', weight: 0.3 }] });
  await rerender(<ExerciseForm />);
  expect(screen.getByLabelText('Name').props.value).toBe('Typed');
  expect(screen.getByTestId('level-chest').props.children).toBe('');
});

test('edit mode says so when the regions could not be loaded', async () => {
  mockParams.mockReturnValue({ exerciseId: 'mine' });
  mockRegions.mockReturnValue({ data: undefined, isError: true });
  await render(<ExerciseForm />);
  expect(screen.getByText('Could not load muscle regions. Go back and try again.')).toBeTruthy();
  expect(screen.queryByText('Loading…')).toBeNull();
  expect(screen.queryByText('Save changes')).toBeNull();
});
