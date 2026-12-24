import { fireEvent, render, screen } from '@testing-library/react-native';
import { QuickLog } from '@/modules/gym/screens/QuickLog';
import type { Exercise, GymSession, GymSet } from '@/modules/gym/types';

const mockReplace = jest.fn();
const mockStackScreen = jest.fn();
const mockSessions = jest.fn();
const mockBack = jest.fn();
const mockParams = jest.fn();
const mockLogSet = jest.fn();
const mockEditSet = jest.fn();
const mockHistory = jest.fn();
const mockExercises = jest.fn();
const mockProfile = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: mockBack, replace: mockReplace }),
  Stack: { Screen: (props: unknown) => (mockStackScreen(props), null) },
  useLocalSearchParams: () => mockParams(),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/modules/gym/hooks/useLogSet', () => ({ useLogSet: () => mockLogSet }));
jest.mock('@/modules/gym/hooks/useSetActions', () => ({ useSetActions: () => ({ editSet: mockEditSet, deleteSet: jest.fn() }) }));
jest.mock('@/modules/gym/hooks/useExercises', () => ({ useExercises: () => mockExercises() }));
jest.mock('@/modules/gym/hooks/useGymHistory', () => ({ useGymHistory: () => mockHistory() }));
jest.mock('@/modules/gym/hooks/useGymSessions', () => ({ useGymSessions: () => mockSessions() }));
jest.mock('@/modules/gym/hooks/useNow', () => ({ useNow: () => new Date('2026-12-21T11:05:07.000Z') }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => mockProfile() }));

const bench: Exercise = { id: 'bench', userId: null, slug: 'bench', name: 'Bench press', equipment: 'free_weight', kind: 'weighted' };
const pullUp: Exercise = { id: 'pull', userId: null, slug: 'pull', name: 'Pull-up', equipment: 'bodyweight', kind: 'bodyweight' };

const aSet = (over: Partial<GymSet> = {}): GymSet => ({
  id: 'old',
  sessionId: 's',
  exerciseId: 'bench',
  weightKg: 100,
  reps: 5,
  isWarmup: false,
  performedAt: '2026-12-20T10:00:00.000Z',
  localDate: '2026-12-20',
  createdAt: '2026-12-20T10:00:00.000Z',
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockParams.mockReturnValue({ exerciseId: 'bench' });
  mockSessions.mockReturnValue({ data: [] });
  mockExercises.mockReturnValue({ data: [bench, pullUp] });
  mockHistory.mockReturnValue({ data: [] });
  mockProfile.mockReturnValue({ data: { weight_unit: 'kg' } });
  mockLogSet.mockReturnValue({ ok: true, set: aSet({ id: 'new' }), analysis: { setId: 'new', first: false, prs: [] } });
});

test('asks to choose an exercise when none is selected', async () => {
  mockParams.mockReturnValue({});
  await render(<QuickLog />);
  expect(screen.getByText('Choose an exercise')).toBeTruthy();
  await fireEvent.press(screen.getByText('Browse exercises'));
  expect(mockReplace).toHaveBeenCalledWith('/gym/library');
});

test('shows the exercise name and equipment', async () => {
  await render(<QuickLog />);
  expect(screen.getByText('Bench press')).toBeTruthy();
  expect(screen.getByText('free weight')).toBeTruthy();
});

test('prefills weight and reps from the last set for the exercise', async () => {
  mockHistory.mockReturnValue({ data: [aSet({ weightKg: 82.5, reps: 6 })] });
  await render(<QuickLog />);
  expect(screen.getByPlaceholderText('Weight').props.value).toBe('82.5');
  expect(screen.getByPlaceholderText('Reps').props.value).toBe('6');
});

test('shows the validation message and does not save when reps are missing', async () => {
  await render(<QuickLog />);
  await fireEvent.changeText(screen.getByPlaceholderText('Weight'), '100');
  await fireEvent.press(screen.getByText('Save set'));
  expect(screen.getByText('Reps must be a whole number from 1 to 100.')).toBeTruthy();
  expect(mockLogSet).not.toHaveBeenCalled();
});

test('saves a valid set with the weight in kg and shows PR lines', async () => {
  mockLogSet.mockReturnValue({
    ok: true,
    set: aSet({ id: 'new' }),
    analysis: {
      setId: 'new',
      first: false,
      prs: [{ kind: 'e1rm', setId: 'new', exerciseId: 'bench', localDate: '2026-12-22', reps: 5, weightKg: 105, value: 122.5, previous: 116.6667 }],
    },
  });
  await render(<QuickLog />);
  await fireEvent.changeText(screen.getByPlaceholderText('Weight'), '105');
  await fireEvent.changeText(screen.getByPlaceholderText('Reps'), '5');
  await fireEvent.press(screen.getByText('Save set'));
  expect(mockLogSet).toHaveBeenCalledWith({ exercise: bench, weightKg: 105, reps: 5, isWarmup: false });
  expect(screen.getByText('New estimated 1RM: 122.5 kg (+5.8 kg)')).toBeTruthy();
});

test('converts pounds to kg using the profile unit', async () => {
  mockProfile.mockReturnValue({ data: { weight_unit: 'lb' } });
  await render(<QuickLog />);
  await fireEvent.changeText(screen.getByPlaceholderText('Weight'), '225');
  await fireEvent.changeText(screen.getByPlaceholderText('Reps'), '5');
  await fireEvent.press(screen.getByText('Save set'));
  expect(mockLogSet).toHaveBeenCalledWith({ exercise: bench, weightKg: 102.058, reps: 5, isWarmup: false });
});

test('the warm-up toggle is passed through', async () => {
  await render(<QuickLog />);
  await fireEvent.changeText(screen.getByPlaceholderText('Weight'), '60');
  await fireEvent.changeText(screen.getByPlaceholderText('Reps'), '8');
  await fireEvent(screen.getByRole('switch'), 'valueChange', true);
  await fireEvent.press(screen.getByText('Save set'));
  expect(mockLogSet).toHaveBeenCalledWith({ exercise: bench, weightKg: 60, reps: 8, isWarmup: true });
});

test('messages for first log, no PR, and pending PR check', async () => {
  await render(<QuickLog />);
  await fireEvent.changeText(screen.getByPlaceholderText('Weight'), '100');
  await fireEvent.changeText(screen.getByPlaceholderText('Reps'), '5');

  mockLogSet.mockReturnValueOnce({ ok: true, set: aSet(), analysis: { setId: 'x', first: true, prs: [] } });
  await fireEvent.press(screen.getByText('Save set'));
  expect(screen.getByText('First log for this exercise. Your baseline is set.')).toBeTruthy();

  mockLogSet.mockReturnValueOnce({ ok: true, set: aSet(), analysis: { setId: 'x', first: false, prs: [] } });
  await fireEvent.press(screen.getByText('Save set'));
  expect(screen.getByText('Set saved.')).toBeTruthy();

  mockLogSet.mockReturnValueOnce({ ok: true, set: aSet(), analysis: null });
  await fireEvent.press(screen.getByText('Save set'));
  expect(screen.getByText('PR check pending until your history loads.')).toBeTruthy();
});

test('a bodyweight exercise allows saving reps with no added weight', async () => {
  mockParams.mockReturnValue({ exerciseId: 'pull' });
  await render(<QuickLog />);
  expect(screen.getByText('Added weight (optional)')).toBeTruthy();
  await fireEvent.changeText(screen.getByPlaceholderText('Reps'), '9');
  await fireEvent.press(screen.getByText('Save set'));
  expect(mockLogSet).toHaveBeenCalledWith({ exercise: pullUp, weightKg: null, reps: 9, isWarmup: false });
});

test('a failed log shows the returned message', async () => {
  mockLogSet.mockReturnValue({ ok: false, message: 'You are signed out. Sign in again to log sets.' });
  await render(<QuickLog />);
  await fireEvent.changeText(screen.getByPlaceholderText('Weight'), '100');
  await fireEvent.changeText(screen.getByPlaceholderText('Reps'), '5');
  await fireEvent.press(screen.getByText('Save set'));
  expect(screen.getByText('You are signed out. Sign in again to log sets.')).toBeTruthy();
});

test('edit mode prefills from the set, saves through mockEditSet and goes mockBack', async () => {
  mockParams.mockReturnValue({ setId: 'old' });
  mockHistory.mockReturnValue({ data: [aSet({ id: 'old', weightKg: 100, reps: 5 })] });
  await render(<QuickLog />);
  expect(screen.getByPlaceholderText('Weight').props.value).toBe('100');
  await fireEvent.changeText(screen.getByPlaceholderText('Reps'), '6');
  await fireEvent.press(screen.getByText('Save changes'));
  expect(mockEditSet).toHaveBeenCalledWith(expect.objectContaining({ id: 'old' }), { weightKg: 100, reps: 6, isWarmup: false });
  expect(mockBack).toHaveBeenCalled();
  expect(mockLogSet).not.toHaveBeenCalled();
});

test('history arriving late does not overwrite typed weight and reps', async () => {
  mockHistory.mockReturnValue({ data: undefined });
  const { rerender } = await render(<QuickLog />);
  await fireEvent.changeText(screen.getByPlaceholderText('Weight'), '70');
  await fireEvent.changeText(screen.getByPlaceholderText('Reps'), '3');
  mockHistory.mockReturnValue({ data: [aSet({ weightKg: 100, reps: 5 })] });
  await rerender(<QuickLog />);
  expect(screen.getByPlaceholderText('Weight').props.value).toBe('70');
  expect(screen.getByPlaceholderText('Reps').props.value).toBe('3');
});

test('history arriving late still prefills the fields the user has not touched', async () => {
  mockHistory.mockReturnValue({ data: undefined });
  const { rerender } = await render(<QuickLog />);
  await fireEvent.changeText(screen.getByPlaceholderText('Weight'), '70');
  mockHistory.mockReturnValue({ data: [aSet({ weightKg: 100, reps: 5 })] });
  await rerender(<QuickLog />);
  expect(screen.getByPlaceholderText('Weight').props.value).toBe('70');
  expect(screen.getByPlaceholderText('Reps').props.value).toBe('5');
});

test('edit mode keeps the stored weight when only reps change', async () => {
  mockParams.mockReturnValue({ setId: 'old' });
  mockHistory.mockReturnValue({ data: [aSet({ id: 'old', weightKg: 61.235, reps: 5 })] });
  await render(<QuickLog />);
  expect(screen.getByPlaceholderText('Weight').props.value).toBe('61.2');
  await fireEvent.changeText(screen.getByPlaceholderText('Reps'), '6');
  await fireEvent.press(screen.getByText('Save changes'));
  expect(mockEditSet).toHaveBeenCalledWith(expect.objectContaining({ id: 'old' }), { weightKg: 61.235, reps: 6, isWarmup: false });
});

test('edit mode keeps a two-decimal stored weight when only reps change', async () => {
  mockParams.mockReturnValue({ setId: 'old' });
  mockHistory.mockReturnValue({ data: [aSet({ id: 'old', weightKg: 82.25, reps: 5 })] });
  await render(<QuickLog />);
  await fireEvent.changeText(screen.getByPlaceholderText('Reps'), '6');
  await fireEvent.press(screen.getByText('Save changes'));
  expect(mockEditSet).toHaveBeenCalledWith(expect.objectContaining({ id: 'old' }), { weightKg: 82.25, reps: 6, isWarmup: false });
});

test('edit mode sends the new weight when the weight text is changed', async () => {
  mockParams.mockReturnValue({ setId: 'old' });
  mockHistory.mockReturnValue({ data: [aSet({ id: 'old', weightKg: 61.235, reps: 5 })] });
  await render(<QuickLog />);
  await fireEvent.changeText(screen.getByPlaceholderText('Weight'), '62');
  await fireEvent.press(screen.getByText('Save changes'));
  expect(mockEditSet).toHaveBeenCalledWith(expect.objectContaining({ id: 'old' }), { weightKg: 62, reps: 5, isWarmup: false });
});

test('loads the sessions so the session picker sees other devices', async () => {
  await render(<QuickLog />);
  expect(mockSessions).toHaveBeenCalled();
});

test('sets the native header title instead of an in-screen title', async () => {
  await render(<QuickLog />);
  expect(mockStackScreen).toHaveBeenLastCalledWith({ options: { title: 'Log a set' } });
  expect(screen.queryByText('Log a set')).toBeNull();
});

test('edit mode sets the header title to Edit set', async () => {
  mockParams.mockReturnValue({ setId: 'old' });
  mockHistory.mockReturnValue({ data: [aSet({ id: 'old' })] });
  await render(<QuickLog />);
  expect(mockStackScreen).toHaveBeenLastCalledWith({ options: { title: 'Edit set' } });
});

test('edit mode shows Loading while the history is undefined', async () => {
  mockParams.mockReturnValue({ setId: 'old' });
  mockHistory.mockReturnValue({ data: undefined });
  await render(<QuickLog />);
  expect(screen.getByText('Loading…')).toBeTruthy();
  expect(screen.queryByText('Choose an exercise')).toBeNull();
});

test('edit mode says so when the set no longer exists', async () => {
  mockParams.mockReturnValue({ setId: 'gone' });
  mockHistory.mockReturnValue({ data: [aSet({ id: 'other' })] });
  await render(<QuickLog />);
  expect(screen.getByText('This set no longer exists.')).toBeTruthy();
  expect(screen.queryByText('Choose an exercise')).toBeNull();
});

test('the warm-up switch has an accessibility label', async () => {
  await render(<QuickLog />);
  expect(screen.getByLabelText('Warm-up set')).toBeTruthy();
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

test('shows the workout banner while a workout is in progress', async () => {
  mockSessions.mockReturnValue({ data: [openWorkout] });
  await render(<QuickLog />);
  expect(screen.getByText('Workout in progress · 1:05:07')).toBeTruthy();
});

test('does not show the workout banner in edit mode', async () => {
  mockSessions.mockReturnValue({ data: [openWorkout] });
  mockParams.mockReturnValue({ setId: 'old' });
  mockHistory.mockReturnValue({ data: [aSet({ id: 'old' })] });
  await render(<QuickLog />);
  expect(screen.queryByText(/Workout in progress/)).toBeNull();
});

test('an archived exercise cannot take new sets', async () => {
  mockExercises.mockReturnValue({ data: [{ ...bench, archived: true }] });
  await render(<QuickLog />);
  expect(screen.getByText('Choose an exercise')).toBeTruthy();
  expect(screen.queryByText('Save set')).toBeNull();
});

test('an existing set of an archived exercise can still be edited', async () => {
  mockParams.mockReturnValue({ setId: 'old' });
  mockExercises.mockReturnValue({ data: [{ ...bench, archived: true }] });
  mockHistory.mockReturnValue({ data: [aSet()] });
  await render(<QuickLog />);
  await fireEvent.changeText(screen.getByPlaceholderText('Reps'), '8');
  await fireEvent.press(screen.getByText('Save changes'));
  expect(mockEditSet).toHaveBeenCalled();
});

test('an unknown setId cannot be used to log a new set to an archived exercise', async () => {
  mockParams.mockReturnValue({ setId: 'bogus', exerciseId: 'bench' });
  mockExercises.mockReturnValue({ data: [{ ...bench, archived: true }] });
  await render(<QuickLog />);
  expect(screen.queryByText('Save set')).toBeNull();
  expect(screen.queryByText('Save changes')).toBeNull();
});
