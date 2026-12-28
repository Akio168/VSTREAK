import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { item, meal } from '@/modules/food/testing';
import { SuggestMeal } from '@/modules/food/screens/SuggestMeal';
import type { Meal } from '@/modules/food/types';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/netinfo', () => ({ addEventListener: jest.fn(() => () => undefined) }));
jest.mock('@/core/supabase/client', () => ({ supabase: { from: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }: { children: React.ReactNode }) => children }));
const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: mockBack }) }));
jest.mock('@/core/useToday', () => ({ useToday: () => ({ today: '2026-12-21' }) }));
const mockMeals = jest.fn();
const mockSettings = jest.fn();
const mockLoad = jest.fn();
jest.mock('@/modules/food/hooks/useMeals', () => ({ useMeals: () => mockMeals() }));
jest.mock('@/modules/food/hooks/useFoodSettings', () => ({ useFoodSettings: () => mockSettings() }));
jest.mock('@/modules/food/hooks/useFoodLoad', () => ({ useFoodLoad: () => mockLoad() }));
const mockAdd = jest.fn();
const mockDelete = jest.fn();
jest.mock('@/modules/food/hooks/useMealActions', () => ({ useMealActions: () => ({ addMeal: mockAdd, deleteMeal: mockDelete }) }));

const past = (id: string, name: string, kcal: number, proteinG: number | null): Meal =>
  meal(id, { localDate: '2026-12-18', items: [item(`${id}-a`, { name, kcal, proteinG })] });
const eggs = past('e', 'Eggs', 200, 15);
const chicken = past('c', 'Chicken', 300, 50);
const rice = past('r', 'Rice', 400, 8);
const eaten = meal('t', { items: [item('t-a', { kcal: 1200, proteinG: 40 })] });
const copy = meal('copy', { items: [item('x', { name: 'Chicken', kcal: 300, proteinG: 50 })] });

const targets = (kcalTarget: number | null) => ({
  data: { kcalTarget, proteinTargetG: kcalTarget === null ? null : 100, photoConsentAt: null },
});
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

let time = 0;
/** Lets enough time pass for the next tap to count as a new one. */
const pause = () => (time += 1000);

beforeEach(() => {
  jest.clearAllMocks();
  time = 10_000;
  jest.spyOn(Date, 'now').mockImplementation(() => time);
  mockMeals.mockReturnValue({ data: [eggs, chicken, rice, eaten] });
  mockSettings.mockReturnValue(targets(2000));
  mockLoad.mockReturnValue({ failed: false, retry: jest.fn() });
  mockAdd.mockResolvedValue({ ok: true, meal: copy });
});

test('shows what is left and what each meal would leave, best protein first', async () => {
  await render(<SuggestMeal />);
  expect(screen.getByText('800')).toBeTruthy();
  expect(screen.getByText('kcal left today')).toBeTruthy();
  expect(screen.getByText('60 g protein to go')).toBeTruthy();
  expect(screen.getByText('300 kcal · 50 g protein\nLeaves 500 kcal, 10 g protein')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: /^Log / }).map((b) => b.props.accessibilityLabel)).toEqual([
    'Log Chicken',
    'Log Eggs',
    'Log Rice',
  ]);
});

test('logs a copy once however fast the taps are, then offers Undo', async () => {
  let answer: (value: unknown) => void = () => undefined;
  mockAdd.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await render(<SuggestMeal />);
  await press('Log Chicken');
  await press('Log Chicken');
  // Still saving, however long that takes.
  pause();
  await press('Log Eggs');
  expect(mockAdd).toHaveBeenCalledTimes(1);
  const input = mockAdd.mock.calls[0][0];
  expect(input).toMatchObject({ note: '', photos: [], items: [{ name: 'Chicken', kcal: 300 }] });
  expect(input.items[0].id).not.toBe('c-a');

  await act(async () => answer({ ok: true, meal: copy }));
  expect(screen.getByText('Logged Chicken')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Log / })).toBeNull();
  pause();
  await press('Done');
  await press('Done');
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('Undo deletes the copy once, and logging works again', async () => {
  await render(<SuggestMeal />);
  await press('Log Chicken');
  // The second tap of a double tap, on what has just appeared under the finger.
  await press('Undo');
  await press('Done');
  expect(mockDelete).not.toHaveBeenCalled();
  expect(mockBack).not.toHaveBeenCalled();

  pause();
  await press('Undo');
  expect(mockDelete).toHaveBeenCalledTimes(1);
  expect(mockDelete).toHaveBeenCalledWith(copy);
  await press('Log Eggs');
  expect(mockAdd).toHaveBeenCalledTimes(1);

  pause();
  await press('Log Eggs');
  expect(mockAdd).toHaveBeenCalledTimes(2);
});

test('a refused save is explained and can be tried again', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  mockAdd.mockResolvedValue({ ok: false, message: 'You are signed out.' });
  await render(<SuggestMeal />);
  await press('Log Chicken');
  expect(alert).toHaveBeenCalledWith('You are signed out.');
  pause();
  await press('Log Chicken');
  expect(mockAdd).toHaveBeenCalledTimes(2);
});

test('without a calorie target, offers to set one', async () => {
  mockSettings.mockReturnValue(targets(null));
  await render(<SuggestMeal />);
  await press('Set targets');
  expect(mockPush).toHaveBeenCalledWith('/food/targets');
});

test.each([
  ['no history', [], 'No meals to choose from yet'],
  ['nothing fitting', [past('p', 'Pizza', 900, 30), eaten], 'Nothing you’ve logged fits in 800 kcal'],
  ['a day used up', [meal('t', { items: [item('a', { kcal: 2100 })] })], 'You’ve reached today’s calories'],
])('with %s, says so and offers to log a meal', async (_, data, message) => {
  mockMeals.mockReturnValue({ data });
  await render(<SuggestMeal />);
  expect(screen.getByText(message)).toBeTruthy();
  await press('Log a meal');
  expect(mockPush).toHaveBeenCalledWith('/food/add');
});

test('with little history, still shows what fits and asks for more', async () => {
  mockMeals.mockReturnValue({ data: [eggs] });
  await render(<SuggestMeal />);
  expect(screen.getByRole('button', { name: 'Log Eggs' })).toBeTruthy();
  expect(screen.getByText('Only a few meals to choose from so far.')).toBeTruthy();
  await press('Log a meal');
  expect(mockPush).toHaveBeenCalledWith('/food/add');
});

test('claims nothing while loading', async () => {
  mockMeals.mockReturnValue({ data: undefined });
  mockSettings.mockReturnValue({ data: undefined });
  await render(<SuggestMeal />);
  expect(screen.getByText('Loading your meals…')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});

test('offers to try again when the food could not be loaded', async () => {
  const retry = jest.fn();
  mockMeals.mockReturnValue({ data: undefined });
  mockLoad.mockReturnValue({ failed: true, retry });
  await render(<SuggestMeal />);
  await press('Retry');
  expect(retry).toHaveBeenCalled();
});
