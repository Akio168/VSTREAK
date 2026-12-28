import { fireEvent, render, screen } from '@testing-library/react-native';
import { item, meal } from '@/modules/food/testing';
import { totalsOf } from '@/modules/food/totals';
import { FoodHome } from '@/modules/food/screens/FoodHome';
import type { Meal } from '@/modules/food/types';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }: { children: React.ReactNode }) => children }));
const mockDay = jest.fn();
const mockSettings = jest.fn();
const mockLoad = jest.fn();
jest.mock('@/modules/food/hooks/useFoodDay', () => ({ useFoodDay: () => mockDay() }));
jest.mock('@/modules/food/hooks/useFoodSettings', () => ({ useFoodSettings: () => mockSettings() }));
jest.mock('@/modules/food/hooks/useFoodLoad', () => ({ useFoodLoad: () => mockLoad() }));
jest.mock('@/modules/food/hooks/usePhotoSource', () => ({ usePhotoSource: () => null }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC' } }) }));
jest.mock('@/core/offline/OfflineProvider', () => ({ createAppQueryClient: jest.fn() }));

const day = (...meals: Meal[]) => ({ today: '2026-12-21', meals, totals: totalsOf(meals.flatMap((m) => m.items)) });

beforeEach(() => {
  jest.clearAllMocks();
  mockLoad.mockReturnValue({ failed: false, retry: jest.fn() });
  mockSettings.mockReturnValue({ data: { kcalTarget: 2200, proteinTargetG: 120, photoConsentAt: null } });
  mockDay.mockReturnValue(day());
});

test('lists the meals with their totals and opens one', async () => {
  mockDay.mockReturnValue(
    day(
      meal('m1', { items: [item('a', { name: 'Toast', kcal: 310, proteinG: null }), item('b', { name: 'Coffee', kcal: 60, proteinG: 3 })] }),
      meal('m2', { items: [item('c', { name: 'Fried rice', kcal: 1000, proteinG: 13, isEstimate: true })], photos: [{ id: 'p' }] }),
    ),
  );
  await render(<FoodHome />);
  expect(screen.getByText('2 meals today')).toBeTruthy();
  expect(screen.getByText('1,370 kcal')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /^Toast, coffee, .*370 kcal, at least 3 g protein/ }));
  expect(mockPush).toHaveBeenCalledWith('/food/meal/m1');
  expect(screen.getByRole('button', { name: /^Fried rice, .*estimated/ })).toBeTruthy();
});

test('says when there are no meals yet, and links to adding one and to the targets', async () => {
  await render(<FoodHome />);
  expect(screen.getByText('No meals yet today.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Add meal' }));
  expect(mockPush).toHaveBeenCalledWith('/food/add');
  await fireEvent.press(screen.getByRole('button', { name: 'Targets, 2,200 kcal · 120 g' }));
  expect(mockPush).toHaveBeenCalledWith('/food/targets');
});

test('never shows an empty day while loading', async () => {
  mockDay.mockReturnValue(null);
  mockSettings.mockReturnValue({ data: undefined });
  await render(<FoodHome />);
  expect(screen.queryByText('No meals yet today.')).toBeNull();
  expect(screen.queryByText(/kcal/)).toBeNull();
  expect(screen.queryByText('Not set')).toBeNull();
});

test('offers to try again when the food could not be loaded', async () => {
  const retry = jest.fn();
  mockDay.mockReturnValue(null);
  mockLoad.mockReturnValue({ failed: true, retry });
  await render(<FoodHome />);
  await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  expect(retry).toHaveBeenCalled();
});
