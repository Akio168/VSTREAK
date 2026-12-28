import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';
import { item, meal } from '@/modules/food/testing';
import { EditMeal } from '@/modules/food/screens/EditMeal';
import { MealDetail } from '@/modules/food/screens/MealDetail';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockGuard = { on: false };
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack }),
  useLocalSearchParams: () => ({ id: 'm1' }),
  usePreventRemove: (on: boolean) => {
    mockGuard.on = on;
    return jest.fn();
  },
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }: { children: React.ReactNode }) => children }));
const mockMeals = jest.fn();
const mockLoad = jest.fn();
const mockEdit = jest.fn();
const mockDelete = jest.fn();
jest.mock('@/modules/food/hooks/useMeals', () => ({ useMeals: () => mockMeals() }));
jest.mock('@/modules/food/hooks/useFoodLoad', () => ({ useFoodLoad: () => mockLoad() }));
jest.mock('@/modules/food/hooks/useMealActions', () => ({ useMealActions: () => ({ editMeal: mockEdit, deleteMeal: mockDelete }) }));
jest.mock('@/modules/food/hooks/usePhotoSource', () => ({ usePhotoSource: () => null }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC' } }) }));
jest.mock('@/core/useToday', () => ({ useToday: () => ({ today: '2026-12-21' }) }));
jest.mock('@/core/offline/OfflineProvider', () => ({ createAppQueryClient: jest.fn() }));

const saved = meal('m1', {
  note: 'two spoons of oil',
  items: [item('a', { name: 'Rice', proteinG: null })],
  photos: [{ id: 'p' }],
});

beforeEach(() => {
  jest.clearAllMocks();
  mockMeals.mockReturnValue({ data: [saved] });
  mockLoad.mockReturnValue({ failed: false, retry: jest.fn() });
});

test('shows a saved meal, with unknown nutrients as a dash read as "not known"', async () => {
  await render(<MealDetail />);
  expect(screen.getByText(/^Today, /)).toBeTruthy();
  expect(screen.getByText('Note: two spoons of oil')).toBeTruthy();
  expect(screen.getByLabelText('Meal photo 1 not available')).toBeTruthy();
  expect(screen.getByText('Protein – · Carbs 44 g · Fat –')).toBeTruthy();
  expect(screen.getByLabelText(/Protein not known, carbs 44 grams, fat not known/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit' }));
  expect(mockPush).toHaveBeenCalledWith('/food/edit/m1');
});

test('asks before deleting and mentions the photos', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await render(<MealDetail />);
  await fireEvent.press(screen.getByRole('button', { name: 'Delete' }));
  expect(alert.mock.calls[0].slice(0, 2)).toEqual(['Delete this meal?', 'The meal and its photos are deleted.']);
  expect(mockDelete).not.toHaveBeenCalled();
  await act(async () => (alert.mock.calls[0][2] as AlertButton[])[1].onPress!());
  expect(mockDelete).toHaveBeenCalledWith(saved);
  expect(mockBack).toHaveBeenCalled();
  expect(screen.queryByText('Meal not found.')).toBeNull();
});

test.each([
  ['Loading…', { data: undefined }, false],
  ['Couldn’t load your food. Check your connection.', { data: undefined }, true],
  ['Meal not found.', { data: [] }, false],
])('says "%s" without a meal to show', async (text, meals, failed) => {
  mockMeals.mockReturnValue(meals);
  mockLoad.mockReturnValue({ failed, retry: jest.fn() });
  await render(<MealDetail />);
  expect(screen.getByText(text)).toBeTruthy();
});

test('editing writes the changes once', async () => {
  await render(<EditMeal />);
  expect(mockGuard.on).toBe(false);
  await fireEvent.press(screen.getByRole('button', { name: /^Rice/ }));
  await fireEvent.changeText(screen.getByLabelText('Calories (kcal)'), '250');
  expect(mockGuard.on).toBe(true);
  const save = screen.getByRole('button', { name: 'Save' });
  await fireEvent.press(save);
  await fireEvent.press(save);
  expect(mockEdit).toHaveBeenCalledTimes(1);
  expect(mockEdit).toHaveBeenCalledWith(saved, {
    note: 'two spoons of oil',
    items: [expect.objectContaining({ id: 'a', kcal: 250 })],
  });
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('does not save a meal without foods', async () => {
  await render(<EditMeal />);
  await fireEvent.press(screen.getByRole('button', { name: /^Rice/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Rice' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByText('Add at least one food.')).toBeTruthy();
  expect(mockEdit).not.toHaveBeenCalled();
});
