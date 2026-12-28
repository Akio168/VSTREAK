import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Alert, Linking, type AlertButton } from 'react-native';
import { handOver } from '@/modules/food/handoff';
import { fakeExpenses } from '@/modules/food/testing';
import { AddMeal } from '@/modules/food/screens/AddMeal';

const mockBack = jest.fn();
const mockAllow = jest.fn();
let mockParams: { mode?: string } = {};
const mockGuard: { on: boolean; blocked?: (options: { repeat: () => void }) => void } = { on: false };
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: jest.fn() }),
  useLocalSearchParams: () => mockParams,
  usePreventRemove: (on: boolean, blocked: (options: { repeat: () => void }) => void) => {
    mockGuard.on = on;
    mockGuard.blocked = blocked;
    return mockAllow;
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
// The test window reports large text; these tests are about the usual layout.
jest.mock('@/ui/useLargeText', () => ({ useLargeText: () => false }));
jest.mock('@/ui/useReduceMotion', () => ({ useReduceMotion: () => true }));

const mockOnline = jest.fn();
jest.mock('@/core/offline/useOnline', () => ({ useOnline: () => mockOnline() }));
jest.mock('@/modules/food/hooks/usePhotoSource', () => ({ usePhotoSource: () => null }));
jest.mock('@/core/offline/OfflineProvider', () => ({ createAppQueryClient: jest.fn() }));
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
jest.mock('@/core/photos/preparePhoto', () => ({ readBase64: async (photo: { id: string }) => `base64-${photo.id}` }));
const mockRequest = jest.fn();
jest.mock('@/modules/food/estimate', () => ({ requestEstimate: (...args: unknown[]) => mockRequest(...args) }));
const mockSettings = jest.fn();
const mockConsent = jest.fn();
jest.mock('@/modules/food/hooks/useFoodSettings', () => ({
  useFoodSettings: () => mockSettings(),
  useFoodSettingsActions: () => ({ setPhotoConsent: mockConsent, saveTargets: jest.fn() }),
}));
const mockAdd = jest.fn();
jest.mock('@/modules/food/hooks/useMealActions', () => ({ useMealActions: () => ({ addMeal: mockAdd }) }));

const photo = (id: string) => ({ id, uri: `file:///cache/${id}.jpg` });
const picked = (...ids: string[]) => ({ ok: true as const, photos: ids.map(photo) });
const rice = { name: 'Fried rice', portion: '1 plate', kcal: 520, proteinG: 13, carbsG: 72, fatG: 19 };
const settings = (photoConsentAt: string | null = '2026-12-01T00:00:00Z') => ({
  data: { kcalTarget: null, proteinTargetG: null, photoConsentAt },
  isError: false,
  fetchStatus: 'idle',
  refetch: jest.fn(),
});

let alert: jest.SpyInstance;
const buttons = () => alert.mock.calls.at(-1)![2] as AlertButton[];
const pressAlert = (text: string) => act(async () => buttons().find((b) => b.text === text)!.onPress?.());

const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => fireEvent.press(button(name));
const disabled = (name: string) => button(name).props.accessibilityState?.disabled === true;
const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
/** As from the Food screen, the widget or the start view: the first photos are estimated at once. */
const addPhotos = async (...ids: string[]) => {
  mockPick.mockResolvedValueOnce(picked(...ids));
  await press('Library');
};
/** Photos that the Food screen took before opening this one. */
const open = async (...ids: string[]) => {
  handOver(ids.map(photo));
  await render(<AddMeal />);
};
const refine = () => fireEvent.press(screen.getByRole('button', { name: /re-estimate$|^Estimate from a photo$/ }));
const fail = (reason: string) => mockRequest.mockResolvedValue({ ok: false, reason });
const hang = () => {
  let answer: (value: unknown) => void = () => undefined;
  mockRequest.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  return (value: unknown) => act(async () => answer(value));
};

beforeEach(() => {
  jest.clearAllMocks();
  mockGuard.on = false;
  mockParams = {};
  handOver([]);
  mockOnline.mockReturnValue(true);
  mockSettings.mockReturnValue(settings());
  mockRecover.mockResolvedValue([]);
  mockRequest.mockResolvedValue({ ok: true, items: [rice], remaining: 9 });
  mockAdd.mockResolvedValue({ ok: true });
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
});

test('estimates a handed over photo at once, and only once', async () => {
  await open('a');
  expect(mockRequest).toHaveBeenCalledTimes(1);
  expect(mockRequest).toHaveBeenCalledWith(['base64-a'], '');
  expect(screen.getByRole('button', { name: /^Fried rice, 1 plate, 520 kcal, estimated/ })).toBeTruthy();
});

test('estimates the first photo picked on the screen itself at once', async () => {
  await render(<AddMeal />);
  expect(screen.queryByRole('button', { name: 'Save meal' })).toBeNull();
  await addPhotos('a');
  expect(mockRequest).toHaveBeenCalledTimes(1);
});

test('offline, sends nothing and offers typing; Try again is off', async () => {
  mockOnline.mockReturnValue(false);
  await open('a');
  expect(screen.getByText('You are offline. Enter the numbers yourself.')).toBeTruthy();
  expect(disabled('Try again')).toBe(true);
  await press('Enter it myself');
  await type('Name', 'Soup');
  await type('Calories (kcal)', '150');
  await press('Save meal');
  expect(mockAdd.mock.calls[0][0].items).toEqual([expect.objectContaining({ name: 'Soup', kcal: 150, proteinG: null })]);
  expect(mockRequest).not.toHaveBeenCalled();
});

test('opens the fields at once when asked to type', async () => {
  mockParams = { mode: 'type' };
  await render(<AddMeal />);
  expect(screen.getByRole('header', { name: 'Enter it yourself' })).toBeTruthy();
  expect(screen.getByLabelText('Name')).toBeTruthy();
});

test('sends nothing while the settings are still loading, and once when they arrive', async () => {
  mockSettings.mockReturnValue({ data: undefined, isError: false, fetchStatus: 'fetching', refetch: jest.fn() });
  await open('a');
  expect(screen.getByText('Preparing your photo')).toBeTruthy();
  expect(mockRequest).not.toHaveBeenCalled();
  mockSettings.mockReturnValue(settings());
  await screen.rerender(<AddMeal />);
  await screen.rerender(<AddMeal />);
  expect(mockRequest).toHaveBeenCalledTimes(1);
});

test('offers to try again when the settings could not be loaded', async () => {
  const refetch = jest.fn();
  mockSettings.mockReturnValue({ data: undefined, isError: true, fetchStatus: 'idle', refetch });
  await open('a');
  await press('Retry');
  expect(refetch).toHaveBeenCalled();
  expect(mockRequest).not.toHaveBeenCalled();
});

test('shows the notice before the first estimate, and "Enter it myself" sends nothing', async () => {
  mockSettings.mockReturnValue(settings(null));
  await open('a');
  expect(screen.getByRole('header', { name: 'Photos are sent to DeepSeek' })).toBeTruthy();
  // The one in the notice.
  await fireEvent.press(screen.getAllByRole('button', { name: 'Enter it myself' }).at(-1)!);
  expect(screen.queryByText('Photos are sent to DeepSeek')).toBeNull();
  expect(screen.getByLabelText('Name')).toBeTruthy();
  expect(mockRequest).not.toHaveBeenCalled();
  expect(mockConsent).not.toHaveBeenCalled();
});

test('agreeing stores the consent and estimates once', async () => {
  mockSettings.mockReturnValue(settings(null));
  await open('a');
  // As the real hook does, the stored consent shows up right away.
  mockConsent.mockImplementationOnce(() => mockSettings.mockReturnValue(settings()));
  await press('Agree and estimate');
  expect(mockConsent).toHaveBeenCalledWith(true);
  expect(mockRequest).toHaveBeenCalledTimes(1);
  expect(mockRequest).toHaveBeenCalledWith(['base64-a'], '');
});

test('an answer fills the form without saving, and Save writes the changed values', async () => {
  await open('a');
  expect(mockAdd).not.toHaveBeenCalled();
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Estimate ready. 1 food.');
  expect(screen.getByText('Check these before you save. Tap one to change it.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /^Fried rice, 1 plate, 520 kcal, estimated/ }));
  await type('Calories (kcal)', '600');
  expect(screen.queryByRole('button', { name: /estimated/ })).toBeNull();
  await press('Save meal');
  expect(mockAdd).toHaveBeenCalledWith({
    note: '',
    photos: [photo('a')],
    items: [expect.objectContaining({ name: 'Fried rice', kcal: 600, proteinG: 13, isEstimate: false })],
  });
  expect(mockAllow).toHaveBeenCalled();
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(mockGuard.on).toBe(false);
});

test('a chosen portion scales the food, which stays an estimate', async () => {
  await open('a');
  await fireEvent.press(screen.getByRole('button', { name: /^Fried rice/ }));
  await fireEvent.press(screen.getByRole('radio', { name: '1½ times the estimate' }));
  expect(screen.getByRole('button', { name: /^Fried rice, 1½ × 1 plate, 780 kcal, estimated/ })).toBeTruthy();
  await press('Save meal');
  expect(mockAdd.mock.calls[0][0].items[0]).toMatchObject({ kcal: 780, proteinG: 20, isEstimate: true });
});

test('a note and more photos go with the next estimate, which is asked for first', async () => {
  await open('a');
  await refine();
  await type('Note (optional)', 'two spoons of oil');
  await addPhotos('b');
  expect(mockRequest).toHaveBeenCalledTimes(1);
  await press('Estimate again');
  expect(alert.mock.calls[0][0]).toBe('Replace these foods?');
  expect(mockRequest).toHaveBeenCalledTimes(1);
  await pressAlert('Replace');
  expect(mockRequest).toHaveBeenLastCalledWith(['base64-a', 'base64-b'], 'two spoons of oil');
});

test('asks before replacing typed foods also before the first estimate', async () => {
  mockSettings.mockReturnValue(settings(null));
  mockParams = { mode: 'type' };
  await render(<AddMeal />);
  await type('Name', 'Soup');
  await refine();
  await addPhotos('a');
  // Typed foods are never sent over by themselves.
  expect(screen.queryByText('Photos are sent to DeepSeek')).toBeNull();
  await press('Estimate');
  expect(alert.mock.calls[0][0]).toBe('Replace these foods?');
  // Cancel does nothing by itself.
  expect(buttons()[0]).toEqual({ text: 'Cancel', style: 'cancel' });
  expect(screen.getByLabelText('Name').props.value).toBe('Soup');
  await pressAlert('Replace');
  expect(screen.getByText('Photos are sent to DeepSeek')).toBeTruthy();
  expect(mockRequest).not.toHaveBeenCalled();
  await fireEvent.press(screen.getAllByRole('button', { name: 'Enter it myself' }).at(-1)!);
  expect(screen.getByLabelText('Name').props.value).toBe('Soup');
  await press('Estimate');
  await pressAlert('Replace');
  await press('Agree and estimate');
  expect(mockRequest).toHaveBeenCalledTimes(1);
});

test('does not ask when the only food is still empty', async () => {
  mockParams = { mode: 'type' };
  await render(<AddMeal />);
  await refine();
  await addPhotos('a');
  expect(alert).not.toHaveBeenCalled();
  expect(mockRequest).toHaveBeenCalledTimes(1);
});

test('can be cancelled, a late answer is dropped, and it can be asked for again', async () => {
  const answer = hang();
  await open('a');
  expect(screen.getByText('Analyzing your meal')).toBeTruthy();
  await press('Cancel');
  await answer({ ok: true, items: [rice], remaining: 1 });
  expect(screen.getByText('This photo has not been estimated.')).toBeTruthy();
  expect(screen.queryByText('Fried rice')).toBeNull();
  await press('Estimate');
  expect(mockRequest).toHaveBeenCalledTimes(2);
});

test('says that it is taking long after 12 seconds', async () => {
  jest.useFakeTimers();
  hang();
  await open('a');
  await act(async () => jest.advanceTimersByTime(12_000));
  expect(screen.getByText('Still working')).toBeTruthy();
  jest.useRealTimers();
});

test.each([
  ['invalid_request', 'These photos could not be used. Try another photo.', 'Retake photo'],
  ['unauthorized', 'Sign in again to get an estimate.', 'Try again'],
  ['no_food', 'No food was found in the photo. Try another photo or enter it yourself.', 'Retake photo'],
  ['unavailable', 'The estimate did not work. Try again or enter it yourself.', 'Try again'],
  ['limit_reached', "You have used today's estimates. You can still enter meals yourself.", null],
])('after %s shows the message and keeps the photo', async (reason, message, action) => {
  fail(reason);
  await open('a');
  expect(screen.getByText(message)).toBeTruthy();
  expect(screen.getByLabelText('Photo of the meal')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Enter it myself' })).toBeTruthy();
  if (action) expect(screen.getByRole('button', { name: action })).toBeTruthy();
  else expect(screen.queryByRole('button', { name: /Try again|Retake|Estimate/ })).toBeNull();
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(message);
});

test('a retake replaces the photo only once there is a new one', async () => {
  fail('no_food');
  await open('a');
  mockTake.mockResolvedValueOnce({ ok: false, reason: 'canceled' });
  await press('Retake photo');
  expect(mockDiscard).not.toHaveBeenCalledWith([photo('a')]);
  mockTake.mockResolvedValueOnce(picked('b'));
  await press('Retake photo');
  expect(mockDiscard).toHaveBeenCalledWith([photo('a')]);
  expect(mockRequest).toHaveBeenLastCalledWith(['base64-b'], '');
});

test('a failed second estimate keeps the foods and leaves trying again in view', async () => {
  await open('a');
  await refine();
  fail('unavailable');
  await press('Estimate again');
  await pressAlert('Replace');
  expect(screen.getByRole('button', { name: /^Fried rice/ })).toBeTruthy();
  expect(screen.getByText('The estimate did not work. Try again or enter it yourself.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Estimate again' })).toBeTruthy();
});

test('a refused camera explains how to change it and leaves the library usable', async () => {
  const settingsApp = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  mockTake.mockResolvedValue({ ok: false, reason: 'denied' });
  await render(<AddMeal />);
  await press('Take a photo of your meal');
  expect(screen.getByText('Camera access is off. Turn it on in Settings, or choose a photo instead.')).toBeTruthy();
  await press('Open Settings');
  expect(settingsApp).toHaveBeenCalled();
  await addPhotos('a');
  expect(screen.getByLabelText('Photo of the meal')).toBeTruthy();
});

test('says when a pick failed, and nothing when it was cancelled', async () => {
  await render(<AddMeal />);
  mockPick.mockResolvedValueOnce({ ok: false, reason: 'canceled' });
  await press('Library');
  expect(screen.queryByText(/could not be added/)).toBeNull();
  mockPick.mockResolvedValueOnce({ ok: false, reason: 'failed' });
  await press('Library');
  expect(screen.getByText('That photo could not be added. Try again or choose another one.')).toBeTruthy();
});

test('takes at most four photos and deletes what does not fit', async () => {
  await open('a', 'b', 'c');
  await refine();
  await addPhotos('d', 'e');
  expect(mockPick).toHaveBeenLastCalledWith(1);
  expect(mockDiscard).toHaveBeenCalledWith([photo('e')]);
  expect(screen.getByText('4 of 4 photos')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Library' })).toBeNull();
});

test('deletes the copy of a removed photo', async () => {
  await open('a', 'b');
  await refine();
  await press('Remove photo 1');
  expect(mockDiscard).toHaveBeenCalledWith([photo('a')]);
  expect(screen.queryByLabelText('Meal photo 2')).toBeNull();
});

test('estimates a photo recovered after Android closed the app', async () => {
  mockRecover.mockResolvedValue([photo('r')]);
  await render(<AddMeal />);
  expect(mockRequest).toHaveBeenCalledWith(['base64-r'], '');
});

test('deletes the photos of an abandoned draft', async () => {
  await open('a');
  await screen.unmount();
  expect(mockDiscard).toHaveBeenLastCalledWith([photo('a')]);
});

test.each(['pick', 'recovery'])('deletes what a %s brings after the screen has gone', async (kind) => {
  let answer: (value: unknown) => void = () => undefined;
  const later = new Promise((resolve) => (answer = resolve));
  if (kind === 'pick') mockPick.mockReturnValue(later);
  else mockRecover.mockReturnValue(later);
  await render(<AddMeal />);
  if (kind === 'pick') await press('Library');
  await screen.unmount();
  await act(async () => answer(kind === 'pick' ? picked('late') : [photo('late')]));
  expect(mockDiscard).toHaveBeenCalledWith([photo('late')]);
});

test('shows a problem at the food concerned', async () => {
  mockParams = { mode: 'type' };
  await render(<AddMeal />);
  await type('Name', 'Soup');
  await press('Save meal');
  expect(screen.getByText('Enter calories from 0 to 10,000.')).toBeTruthy();
  expect(screen.getByText('Check Soup: Enter calories from 0 to 10,000.')).toBeTruthy();
  expect(mockAdd).not.toHaveBeenCalled();
});

test('pressing Save twice saves once, and leaving while saving does not delete the photos', async () => {
  let done: (value: unknown) => void = () => undefined;
  mockAdd.mockReturnValue(new Promise((resolve) => (done = resolve)));
  await open('a');
  const save = button('Save meal');
  await fireEvent.press(save);
  await fireEvent.press(save);
  expect(mockAdd).toHaveBeenCalledTimes(1);
  await screen.unmount();
  expect(mockDiscard).not.toHaveBeenCalledWith([photo('a')]);
  await act(async () => done({ ok: true }));
});

test('keeps everything and allows another try when saving fails', async () => {
  mockAdd.mockRejectedValueOnce(new Error('disk'));
  await open('a');
  await press('Save meal');
  expect(screen.getByText('The meal could not be saved. Try again.')).toBeTruthy();
  await press('Save meal');
  expect(mockAdd).toHaveBeenCalledTimes(2);
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('asks before leaving with something unsaved, and not otherwise', async () => {
  await render(<AddMeal />);
  expect(mockGuard.on).toBe(false);
  await press('Close');
  expect(mockBack).toHaveBeenCalled();
  await press('Enter it myself');
  expect(mockGuard.on).toBe(false);
  await type('Name', 'Soup');
  expect(mockGuard.on).toBe(true);
  const repeat = jest.fn();
  await act(async () => mockGuard.blocked!({ repeat }));
  expect(alert.mock.calls[0].slice(0, 2)).toEqual(['Discard this meal?', 'It has not been saved.']);
  expect(repeat).not.toHaveBeenCalled();
  await pressAlert('Discard');
  expect(repeat).toHaveBeenCalled();
});

test('keeps a typed food open while its fields are filled in', async () => {
  mockParams = { mode: 'type' };
  await render(<AddMeal />);
  await type('Name', 'Soup');
  await type('Calories (kcal)', '150');
  await press('Add food');
  expect(screen.getAllByLabelText('Name')).toHaveLength(2);
});

test('removing the last food keeps the form', async () => {
  await open('a');
  await fireEvent.press(screen.getByRole('button', { name: /^Fried rice/ }));
  await press('Remove Fried rice');
  expect(screen.getByRole('button', { name: 'Save meal' })).toBeTruthy();
  expect(screen.queryByText('This photo has not been estimated.')).toBeNull();
});

test('at the daily limit a second estimate cannot be asked for', async () => {
  await open('a');
  await refine();
  fail('limit_reached');
  await press('Estimate again');
  await pressAlert('Replace');
  expect(disabled('Estimate again')).toBe(true);
});

const PRICE = 'Price (optional), in Singapore dollar';
const added = { ok: true, meal: { id: 'new', localDate: '2026-12-28' } };

/** The form of a meal typed by hand, with a price field. */
async function typedMeal(expenses = fakeExpenses()) {
  mockParams = { mode: 'type' };
  mockAdd.mockResolvedValue(added);
  await render(<AddMeal />, { wrapper: expenses.wrapper });
  await type('Name', 'Chicken rice');
  await type('Calories (kcal)', '610');
  return expenses;
}

test('a price is saved after the meal, under its id, date and foods', async () => {
  const { save } = await typedMeal();
  expect(screen.getByText('Saved as a Food expense in Money.')).toBeTruthy();
  await type(PRICE, '5.50');
  await press('Save meal');
  expect(save.mock.calls).toEqual([[{ id: 'new', localDate: '2026-12-28', title: 'Chicken rice' }, 550]]);
  expect(mockBack).toHaveBeenCalled();
});

test('a meal without a price writes no expense', async () => {
  const { save } = await typedMeal();
  await press('Save meal');
  expect(mockAdd).toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
});

test.each([
  ['5.5555', 'Use at most 2 decimal places.'],
  ['0', 'Enter an amount above zero.'],
])('the price "%s" stops saving before the meal is written', async (text, message) => {
  await typedMeal();
  await type(PRICE, text);
  await press('Save meal');
  expect(screen.getByText(`Check the price: ${message}`)).toBeTruthy();
  expect(screen.queryByText('Saved as a Food expense in Money.')).toBeNull();
  expect(mockAdd).not.toHaveBeenCalled();
});

test('a refused price is told, and the meal is saved once', async () => {
  const expenses = await typedMeal();
  expenses.save.mockReturnValue({ ok: false, message: 'Not now.' });
  await type(PRICE, '5.50');
  await press('Save meal');
  await press('Save meal');
  expect(mockAdd).toHaveBeenCalledTimes(1);
  expect(alert).toHaveBeenCalledWith('Meal saved without its price', 'Not now.');
  expect(mockBack).toHaveBeenCalled();
});

test.each([
  ['Loading…', false],
  ['Not loaded', true],
])('a price field reading "%s" is locked and the meal still saves', async (shown, failed) => {
  const { save } = await typedMeal(fakeExpenses({ price: undefined, failed }));
  expect(screen.getByLabelText(PRICE).props).toMatchObject({ value: shown, editable: false });
  expect(screen.queryByText('Couldn’t load the price.') !== null).toBe(failed);
  await press('Save meal');
  expect(mockAdd).toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
});

test('a typed price outlasts a new estimate, which does not wait for it', async () => {
  const expenses = fakeExpenses({ price: undefined });
  mockRequest.mockResolvedValue({ ok: true, items: [rice] });
  handOver([photo('a')]);
  const view = await render(<AddMeal />, { wrapper: expenses.wrapper });
  expect(mockRequest).toHaveBeenCalledTimes(1);
  expenses.set({ price: null });
  await view.rerender(<AddMeal />);
  await refine();
  await type(PRICE, '7');
  await press('Estimate again');
  await pressAlert('Replace');
  expect(screen.getByLabelText(PRICE).props.value).toBe('7');
});
