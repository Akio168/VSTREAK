import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { BurnedTodayProvider, type BurnedToday, type BurnedTodaySource } from '@/core/energy/burnedToday';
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
let mockFontScale = 1;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: 375, height: 812, scale: 3, fontScale: mockFontScale }),
}));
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

const supplier = (burned: BurnedToday | null): BurnedTodaySource =>
  function Supplier({ children }) {
    return <>{children(burned)}</>;
  };

const widget = (source: BurnedTodaySource | undefined) => (
  <BurnedTodayProvider source={source}>
    <FoodWidget />
  </BurnedTodayProvider>
);
const show = (burned: BurnedToday | null = { kcal: 380.4, missing: 'none' }) => render(widget(supplier(burned)));

beforeEach(() => {
  jest.clearAllMocks();
  mockFontScale = 1;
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
  expect(screen.getByRole('header', { name: 'Food today' })).toBeTruthy();
  expect(screen.getByText('Loading…')).toBeTruthy();
  expect(screen.queryByText(/kcal/)).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.queryByRole('link')).toBeNull();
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
  expect(screen.getByRole('header', { name: 'Food today' })).toBeTruthy();
  expect(screen.getByText('Couldn’t load your food. Check your connection.')).toBeTruthy();
  expect(screen.queryByText('Loading…')).toBeNull();
  expect(screen.queryByText(/kcal/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  expect(retry).toHaveBeenCalled();
  expect(mockCleanup).toHaveBeenCalled();
});

test('keeps showing what it has when a later load fails', async () => {
  mockLoad.mockReturnValue({ failed: true, retry: jest.fn() });
  await show();
  expect(screen.getByText('1,020 kcal')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
});

test('cleans up leftover photos while it is shown', async () => {
  await show();
  expect(mockCleanup).toHaveBeenCalled();
});

test('with both targets shows each with its bar and what is left', async () => {
  await show();
  expect(screen.getByText('1,020 kcal')).toBeTruthy();
  expect(screen.getByText('of 2,200 kcal')).toBeTruthy();
  expect(screen.getByText('1,180 kcal left')).toBeTruthy();
  expect(screen.getByText('75 g')).toBeTruthy();
  expect(screen.getByText('of 120 g')).toBeTruthy();
  expect(screen.getByText('45 g left')).toBeTruthy();
  expect(screen.queryByText('Set targets')).toBeNull();
  const width = (id: string) => StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style).width;
  expect(width('bar-kcal')).toBe(`${(1020 / 2200) * 100}%`);
  expect(width('bar-protein')).toBe('62.5%');
});

test.each([
  ['calorie', targets(2200, null), 'bar-kcal', 'bar-protein'],
  ['protein', targets(null, 120), 'bar-protein', 'bar-kcal'],
])('with only a %s target shows one bar and the other total plainly', async (_name, settings, shown, hidden) => {
  mockSettings.mockReturnValue(settings);
  await show();
  expect(screen.getByTestId(shown, { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByTestId(hidden, { includeHiddenElements: true })).toBeNull();
  expect(screen.getByText('1,020 kcal')).toBeTruthy();
  expect(screen.getByText('75 g')).toBeTruthy();
  expect(screen.getAllByText(/ left$/)).toHaveLength(1);
  expect(screen.queryByText('Set targets')).toBeNull();
});

test('without targets shows totals only and links to setting them', async () => {
  mockSettings.mockReturnValue(targets(null, null));
  await show();
  expect(screen.getByText('1,020 kcal')).toBeTruthy();
  expect(screen.queryByText(/^of /)).toBeNull();
  expect(screen.queryByText(/ left$/)).toBeNull();
  await fireEvent.press(screen.getByRole('link', { name: 'Set targets' }));
  expect(mockPush).toHaveBeenCalledWith('/food/targets', { withAnchor: true });
});

test('with nothing logged says so and offers to add a meal', async () => {
  mockDay.mockReturnValue(day());
  await show({ kcal: 0, missing: 'none' });
  expect(screen.getByText('No meals yet today')).toBeTruthy();
  expect(screen.queryByText('Protein')).toBeNull();
  expect(screen.queryByText('estimated')).toBeNull();
  expect(screen.queryByText('Set targets')).toBeNull();
  // One button, not a second one in the header.
  expect(screen.getAllByRole('button', { name: 'Add meal' })).toHaveLength(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Add meal' }));
  expect(mockPush).toHaveBeenCalledWith('/food/add', { withAnchor: true });
  // No workout is a known zero, with nothing approximate about it.
  expect(screen.getByText('0 kcal')).toBeTruthy();
  expect(screen.queryByText('approximate')).toBeNull();
});

test('with nothing logged and no targets still links to setting them', async () => {
  mockDay.mockReturnValue(day());
  mockSettings.mockReturnValue(targets(null, null));
  await show();
  expect(screen.getByText('No meals yet today')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Set targets' })).toBeTruthy();
});

test('adds a meal from the header once there is one', async () => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Add meal' }));
  expect(mockPush).toHaveBeenCalledWith('/food/add', { withAnchor: true });
});

test.each([
  ['with', targets(2200, 120)],
  ['without', targets(null, null)],
])('notes a food without protein, %s targets', async (_name, settings) => {
  mockSettings.mockReturnValue(settings);
  mockDay.mockReturnValue(day(item('i1', { proteinG: 30 }), item('i2', { proteinG: null })));
  await show();
  expect(screen.getByText('30 g')).toBeTruthy();
  expect(screen.getByText('Some foods have no protein value')).toBeTruthy();
});

test('says "estimated" beside both totals when a food is an estimate', async () => {
  mockDay.mockReturnValue(eaten({ isEstimate: true }));
  await show();
  expect(screen.getAllByText('estimated')).toHaveLength(2);
});

test('leaves "estimated" out when no food is one', async () => {
  await show();
  expect(screen.queryByText('estimated')).toBeNull();
});

test('writes out how far over the targets the day is, without changing colour', async () => {
  await show();
  const colour = () => StyleSheet.flatten(screen.getByTestId('bar-kcal', { includeHiddenElements: true }).props.style);
  const under = colour().backgroundColor;
  await screen.unmount();
  mockDay.mockReturnValue(eaten({ kcal: 2500, proteinG: 130 }));
  await show();
  expect(screen.getByText('300 kcal over')).toBeTruthy();
  expect(screen.getByText('10 g over')).toBeTruthy();
  expect(colour().backgroundColor).toBe(under);
  expect(colour().width).toBe('100%');
});

test('says when a target is exactly reached', async () => {
  mockDay.mockReturnValue(eaten({ kcal: 2200, proteinG: 120 }));
  await show();
  expect(screen.getAllByText('Target reached')).toHaveLength(2);
});

test('shows the calories burned as approximate', async () => {
  await show();
  expect(screen.getByText('Burned in workouts')).toBeTruthy();
  expect(screen.getByText('380 kcal')).toBeTruthy();
  expect(screen.getByText('approximate')).toBeTruthy();
});

test('says when some workouts are not counted', async () => {
  await show({ kcal: 300, missing: 'some' });
  expect(screen.getByText('300 kcal')).toBeTruthy();
  expect(screen.getByText('Some workouts are not counted')).toBeTruthy();
});

test('asks for a bodyweight when no workout can be estimated', async () => {
  await show({ kcal: 0, missing: 'all' });
  expect(screen.queryByText('0 kcal')).toBeNull();
  await fireEvent.press(screen.getByRole('link', { name: 'Add your bodyweight' }));
  expect(mockPush).toHaveBeenCalledWith('/body-stats');
});

test('shows that the burned calories are still loading', async () => {
  await show(null);
  expect(screen.getByText('Burned in workouts')).toBeTruthy();
  expect(screen.getByText('Loading…')).toBeTruthy();
  expect(screen.getByText('1,020 kcal')).toBeTruthy();
});

test('leaves the burned calories out when no module supplies them', async () => {
  await render(widget(undefined));
  expect(screen.queryByText('Burned in workouts')).toBeNull();
  expect(screen.getByText('1,180 kcal left')).toBeTruthy();
});

test('does not take the burned calories off what was eaten', async () => {
  await show({ kcal: 900, missing: 'none' });
  expect(screen.getByText('1,020 kcal')).toBeTruthy();
  expect(screen.getByText('1,180 kcal left')).toBeTruthy();
});

test.each([
  [1, 'row'],
  [2, 'column'],
])('at font scale %s lays the two numbers out as a %s', async (fontScale, direction) => {
  mockFontScale = fontScale;
  await show();
  expect(StyleSheet.flatten(screen.getByTestId('food-split').props.style).flexDirection).toBe(direction);
});
