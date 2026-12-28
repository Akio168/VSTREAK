import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { item, meal } from '@/modules/food/testing';
import { totalsOf } from '@/modules/food/totals';
import type { FoodItem, FoodSettings } from '@/modules/food/types';
import { FoodWidget } from '@/modules/food/widgets/FoodWidget';

const mockPush = jest.fn();
const mockDay = jest.fn();
const mockSettings = jest.fn();
const mockCleanup = jest.fn();
const mockLoad = jest.fn();
// Jest's own window has a font scale of 2; the tests start at the normal size.
let mockLarge = false;
jest.mock('@/ui/useLargeText', () => ({ useLargeText: () => mockLarge }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/modules/food/hooks/useFoodDay', () => ({ useFoodDay: () => mockDay() }));
jest.mock('@/modules/food/hooks/useFoodLoad', () => ({ useFoodLoad: () => mockLoad() }));
jest.mock('@/modules/food/hooks/useFoodSettings', () => ({ useFoodSettings: () => mockSettings() }));
jest.mock('@/modules/food/hooks/usePhotoCleanup', () => ({ usePhotoCleanup: () => mockCleanup() }));
jest.mock('@/core/offline/OfflineProvider', () => ({ createAppQueryClient: jest.fn() }));

const day = (...items: FoodItem[]) => ({
  today: '2026-12-21',
  meals: items.length === 0 ? [] : [meal('m1', { items })],
  totals: totalsOf(items),
});
const eaten = (over: Partial<FoodItem> = {}) => day(item('i1', { kcal: 1020, proteinG: 75, ...over }));
const targets = (kcalTarget: number | null, proteinTargetG: number | null) => ({
  data: { kcalTarget, proteinTargetG, photoConsentAt: null } satisfies FoodSettings,
});

const show = () => render(<FoodWidget />);
const arc = (id: string) => screen.getByTestId(id, { includeHiddenElements: true });

beforeEach(() => {
  jest.clearAllMocks();
  mockLarge = false;
  mockLoad.mockReturnValue({ failed: false, retry: jest.fn() });
  mockDay.mockReturnValue(eaten());
  mockSettings.mockReturnValue(targets(2200, 120));
});

test.each([
  ['the meals', () => mockDay.mockReturnValue(null)],
  ['the targets', () => mockSettings.mockReturnValue({ data: undefined })],
])('says it is loading, never zeros, without %s', async (_name, unload) => {
  unload();
  await show();
  expect(screen.getByText('Loading…')).toBeTruthy();
  expect(screen.queryByText(/kcal/)).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
  expect(mockCleanup).toHaveBeenCalled();
});

test.each([
  ['the meals', () => mockDay.mockReturnValue(null)],
  ['the targets', () => mockSettings.mockReturnValue({ data: undefined })],
])('offers to try again when %s could not be loaded', async (_name, unload) => {
  unload();
  const retry = jest.fn();
  mockLoad.mockReturnValue({ failed: true, retry });
  await show();
  expect(screen.getByText('Couldn’t load your food. Check your connection.')).toBeTruthy();
  expect(screen.queryByText('Loading…')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  expect(retry).toHaveBeenCalled();
});

test('keeps showing what it has when a later load fails', async () => {
  mockLoad.mockReturnValue({ failed: true, retry: jest.fn() });
  await show();
  expect(screen.getByText('1,180')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
});

test('cleans up leftover photos while it is shown', async () => {
  await show();
  expect(mockCleanup).toHaveBeenCalled();
});

test('shows what is left in the ring, and what was eaten and the protein beside it', async () => {
  await show();
  expect(screen.getByText('1,180')).toBeTruthy();
  expect(screen.getByText('kcal left')).toBeTruthy();
  expect(screen.getByText('1,020 of 2,200')).toBeTruthy();
  expect(screen.getByText('75 g of 120')).toBeTruthy();
  expect(arc('ring-kcal').props.strokeDasharray).toBeDefined();
  expect(StyleSheet.flatten(arc('bar-protein').props.style).width).toBe('62.5%');
  expect(screen.queryByText('Set targets')).toBeNull();
});

test('without a calorie target says once what was eaten, with no ring to fill', async () => {
  mockSettings.mockReturnValue(targets(null, 120));
  await show();
  expect(screen.getByText('1,020')).toBeTruthy();
  expect(screen.getByText('kcal eaten')).toBeTruthy();
  expect(screen.queryByText('Eaten')).toBeNull();
  expect(screen.queryByTestId('ring-kcal', { includeHiddenElements: true })).toBeNull();
});

test('without a protein target shows the total alone', async () => {
  mockSettings.mockReturnValue(targets(2200, null));
  await show();
  expect(screen.getByText('75 g')).toBeTruthy();
  expect(screen.queryByTestId('bar-protein', { includeHiddenElements: true })).toBeNull();
});

test('without targets links to setting them', async () => {
  mockSettings.mockReturnValue(targets(null, null));
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Set targets' }));
  expect(mockPush).toHaveBeenCalledWith('/food/targets', { withAnchor: true });
});

test('with nothing logged still shows the ring, with the protein beside it', async () => {
  mockDay.mockReturnValue(day());
  await show();
  expect(screen.getByText('2,200')).toBeTruthy();
  expect(screen.getByText('kcal left')).toBeTruthy();
  expect(screen.getByText('0 of 2,200')).toBeTruthy();
  expect(screen.getByText('0 g of 120')).toBeTruthy();
});

test('with nothing logged and no targets offers to set them', async () => {
  mockDay.mockReturnValue(day());
  mockSettings.mockReturnValue(targets(null, null));
  await show();
  expect(screen.getByText('kcal eaten')).toBeTruthy();
  expect(screen.getByText('0 g')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Set targets' })).toBeTruthy();
});

test('says how far over the target the day is', async () => {
  mockDay.mockReturnValue(eaten({ kcal: 2500 }));
  await show();
  expect(screen.getByText('300')).toBeTruthy();
  expect(screen.getByText('kcal over')).toBeTruthy();
});

test('says when no food has a protein value, rather than zero', async () => {
  mockDay.mockReturnValue(eaten({ proteinG: null }));
  await show();
  expect(screen.getByText('– of 120')).toBeTruthy();
  expect(screen.getByText('Some foods have no protein value')).toBeTruthy();
});

test('marks an estimated day once', async () => {
  mockDay.mockReturnValue(eaten({ isEstimate: true }));
  await show();
  expect(screen.getByText('Eaten · estimated')).toBeTruthy();
  expect(screen.getAllByText(/estimated/)).toHaveLength(1);
});

test.each([
  [false, 'row'],
  [true, 'column'],
])('with large text %s lays the ring and the figures out as a %s', async (large, direction) => {
  mockLarge = large;
  await show();
  expect(StyleSheet.flatten(screen.getByTestId('food-hero').props.style).flexDirection).toBe(direction);
});
