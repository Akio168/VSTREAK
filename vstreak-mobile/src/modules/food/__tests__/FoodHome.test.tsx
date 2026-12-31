import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { item, meal } from '@/modules/food/testing';
import { totalsOf } from '@/modules/food/totals';
import { handedOver, handOver } from '@/modules/food/handoff';
import { FoodHome } from '@/modules/food/screens/FoodHome';
import type { Meal } from '@/modules/food/types';
import { Alert, Linking, type AlertButton } from 'react-native';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
}));
jest.mock('@/ui/useLargeText', () => ({ useLargeText: () => false }));
jest.mock('@/core/useToday', () => ({ useToday: () => ({ today: '2026-12-21' }) }));
const mockDiscard = jest.fn();
jest.mock('@/core/photos/photoCache', () => ({ discardPhotos: (photos: unknown[]) => mockDiscard(photos) }));
const mockTake = jest.fn();
const mockPick = jest.fn();
const mockRecover = jest.fn();
jest.mock('@/core/photos/pickPhotos', () => ({
  takePhoto: () => mockTake(),
  pickPhotos: (limit: number) => mockPick(limit),
  recoverPhotos: () => mockRecover(),
}));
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
  handOver([]);
  mockRecover.mockResolvedValue([]);
  mockLoad.mockReturnValue({ failed: false, retry: jest.fn() });
  mockSettings.mockReturnValue({ data: { kcalTarget: 2200, proteinTargetG: 120, photoConsentAt: null } });
  mockDay.mockReturnValue(day());
});

const photo = { id: 'p1', uri: 'file:///p1.jpg' };
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const tape = () => screen.getByTestId('day-meter').props.accessibilityLabel;

test('shows what is left, the bar of the day and the meals, newest first', async () => {
  mockDay.mockReturnValue(
    day(
      meal('m1', {
        eatenAt: '2026-12-21T07:00:00.000Z',
        items: [item('a', { name: 'Toast', kcal: 310, proteinG: null }), item('b', { name: 'Coffee', kcal: 60, proteinG: 3 })],
      }),
      meal('m2', {
        eatenAt: '2026-12-21T12:00:00.000Z',
        items: [item('c', { name: 'Fried rice', kcal: 1000, proteinG: 13, isEstimate: true })],
        photos: [{ id: 'p' }],
      }),
    ),
  );
  await render(<FoodHome />);
  expect(screen.getByText('Today')).toBeTruthy();
  expect(screen.getByText('830')).toBeTruthy();
  expect(screen.getByText('kcal left of 2,200 · estimated')).toBeTruthy();
  expect(screen.getByText('2 today')).toBeTruthy();
  expect(screen.getByLabelText('Protein 16 grams of 120')).toBeTruthy();
  expect(tape()).toBe('1,370 of 2,200 kilocalories, in 2 meals');
  const rows = screen.getAllByRole('button', { name: /kcal/ }).map((row) => row.props.accessibilityLabel);
  expect(rows[0]).toMatch(/^Fried rice, .*estimated/);
  await fireEvent.press(screen.getByRole('button', { name: /^Toast, coffee, .*370 kcal, at least 3 g protein/ }));
  expect(mockPush).toHaveBeenCalledWith('/food/meal/m1');
});

test('says by how much the day is over', async () => {
  mockDay.mockReturnValue(day(meal('m1', { items: [item('a', { kcal: 2500 })] })));
  await render(<FoodHome />);
  expect(screen.getByText('300')).toBeTruthy();
  expect(screen.getByText('kcal over 2,200')).toBeTruthy();
});

test('the empty day invites a first meal', async () => {
  await render(<FoodHome />);
  expect(screen.getByText('No meals yet today')).toBeTruthy();
  expect(screen.getByText('2,200')).toBeTruthy();
  await press('Targets');
  expect(mockPush).toHaveBeenCalledWith('/food/targets');
});

test('without a target, shows what was eaten and offers to set one', async () => {
  mockSettings.mockReturnValue({ data: { kcalTarget: null, proteinTargetG: null, photoConsentAt: null } });
  await render(<FoodHome />);
  expect(screen.getByText('kcal eaten')).toBeTruthy();
  // The card offers to set a target, so the list does not offer it a second time.
  expect(screen.queryByRole('button', { name: 'Targets' })).toBeNull();
  await press('Set a daily target');
  expect(mockPush).toHaveBeenCalledWith('/food/targets');
});

test.each([
  ['Take a photo of your meal', mockTake],
  ['Choose from library', mockPick],
])('"%s" hands the photo to the meal', async (name, picker) => {
  picker.mockResolvedValue({ ok: true, photos: [photo] });
  await render(<FoodHome />);
  await press(name);
  expect(handedOver()).toEqual([photo]);
  expect(mockPush).toHaveBeenCalledWith('/food/add');
});

test('a cancelled camera stays on Food', async () => {
  mockTake.mockResolvedValue({ ok: false, reason: 'canceled' });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await render(<FoodHome />);
  await press('Take a photo of your meal');
  expect(mockPush).not.toHaveBeenCalled();
  expect(alert).not.toHaveBeenCalled();
});

test('a refused camera offers the library and the settings', async () => {
  mockTake.mockResolvedValue({ ok: false, reason: 'denied' });
  mockPick.mockResolvedValue({ ok: true, photos: [photo] });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const settingsApp = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  await render(<FoodHome />);
  await press('Take a photo of your meal');
  expect(alert.mock.calls[0][0]).toBe('Camera access is off');
  const [library, openSettings] = alert.mock.calls[0][2] as AlertButton[];
  openSettings.onPress!();
  expect(settingsApp).toHaveBeenCalled();
  await act(async () => library.onPress!());
  expect(mockPush).toHaveBeenCalledWith('/food/add');
});

test('opens the fields to type a meal', async () => {
  await render(<FoodHome />);
  await press('Enter it myself');
  expect(mockPush).toHaveBeenCalledWith('/food/add?mode=type');
});

test('takes a recovered photo to the meal', async () => {
  mockRecover.mockResolvedValue([photo]);
  await render(<FoodHome />);
  expect(handedOver()).toEqual([photo]);
  expect(mockPush).toHaveBeenCalledWith('/food/add');
});

test('deletes a photo that arrives after the screen has gone', async () => {
  let answer: (value: unknown) => void = () => undefined;
  mockTake.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await render(<FoodHome />);
  await press('Take a photo of your meal');
  await screen.unmount();
  await act(async () => answer({ ok: true, photos: [photo] }));
  expect(mockDiscard).toHaveBeenCalledWith([photo]);
  expect(mockPush).not.toHaveBeenCalled();
});

test('asks what to eat', async () => {
  await render(<FoodHome />);
  await press('What should I eat?');
  expect(mockPush).toHaveBeenCalledWith('/food/suggest');
});

test('never shows an empty day while loading', async () => {
  mockDay.mockReturnValue(null);
  mockSettings.mockReturnValue({ data: undefined });
  await render(<FoodHome />);
  expect(screen.getByLabelText('Loading your meals')).toBeTruthy();
  expect(screen.queryByText('No meals yet today')).toBeNull();
  expect(screen.queryByText(/kcal/)).toBeNull();
  // The camera still works.
  expect(screen.getByRole('button', { name: 'Take a photo of your meal' })).toBeTruthy();
});

test('offers to try again when the food could not be loaded', async () => {
  const retry = jest.fn();
  mockDay.mockReturnValue(null);
  mockLoad.mockReturnValue({ failed: true, retry });
  await render(<FoodHome />);
  await press('Retry');
  expect(retry).toHaveBeenCalled();
});

test('an empty day keeps the whole card, with nothing eaten yet', async () => {
  await render(<FoodHome />);
  expect(screen.getByLabelText('Protein 0 grams of 120')).toBeTruthy();
  expect(screen.getByLabelText('Carbs 0 grams')).toBeTruthy();
});

test('keeps Targets within reach when the food could not be loaded', async () => {
  mockDay.mockReturnValue(null);
  mockSettings.mockReturnValue({ data: { kcalTarget: null, proteinTargetG: null, photoConsentAt: null } });
  await render(<FoodHome />);
  await press('Targets');
  expect(mockPush).toHaveBeenCalledWith('/food/targets');
});

test('the assistant button opens the assistant from Food', async () => {
  await render(<FoodHome />);
  await fireEvent.press(screen.getByRole('button', { name: 'Assistant' }));
  expect(mockPush).toHaveBeenCalledWith('/assistant?from=food');
});
