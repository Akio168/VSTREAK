import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Alert, Linking, type AlertButton } from 'react-native';
import { AddMeal } from '@/modules/food/screens/AddMeal';

const mockBack = jest.fn();
const mockAllow = jest.fn();
const mockGuard: { on: boolean; blocked?: (options: { repeat: () => void }) => void } = { on: false };
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, push: jest.fn() }),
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
const addPhotos = async (...ids: string[]) => {
  mockPick.mockResolvedValueOnce(picked(...ids));
  await press('Library');
};

beforeEach(() => {
  jest.clearAllMocks();
  mockGuard.on = false;
  mockOnline.mockReturnValue(true);
  mockSettings.mockReturnValue(settings());
  mockRecover.mockResolvedValue([]);
  mockRequest.mockResolvedValue({ ok: true, items: [rice], remaining: 9 });
  mockAdd.mockResolvedValue({ ok: true });
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
});

test('Estimate is off without a photo, and on with one', async () => {
  await render(<AddMeal />);
  expect(disabled('Estimate')).toBe(true);
  expect(screen.getByText('Add a photo to get an estimate.')).toBeTruthy();
  await addPhotos('a');
  expect(disabled('Estimate')).toBe(false);
  expect(screen.getByLabelText('Meal photo 1')).toBeTruthy();
});

test('offline, Estimate is off and the fields for typing are open', async () => {
  mockOnline.mockReturnValue(false);
  await render(<AddMeal />);
  await addPhotos('a');
  expect(screen.getByText('You are offline. Enter the numbers yourself.')).toBeTruthy();
  expect(disabled('Estimate')).toBe(true);
  await type('Name', 'Soup');
  await type('Calories (kcal)', '150');
  await press('Save');
  expect(mockAdd.mock.calls[0][0].items).toEqual([expect.objectContaining({ name: 'Soup', kcal: 150, proteinG: null })]);
  expect(mockRequest).not.toHaveBeenCalled();
});

test('sends nothing while the settings are still loading', async () => {
  mockSettings.mockReturnValue({ data: undefined, isError: false, fetchStatus: 'fetching', refetch: jest.fn() });
  await render(<AddMeal />);
  await addPhotos('a');
  expect(disabled('Estimate')).toBe(true);
});

test('offers to try again when the settings could not be loaded', async () => {
  const refetch = jest.fn();
  mockSettings.mockReturnValue({ data: undefined, isError: true, fetchStatus: 'idle', refetch });
  await render(<AddMeal />);
  await press('Retry');
  expect(refetch).toHaveBeenCalled();
});

test('shows the notice before the first estimate, and "Enter it myself" sends nothing', async () => {
  mockSettings.mockReturnValue(settings(null));
  await render(<AddMeal />);
  await addPhotos('a');
  await press('Estimate');
  expect(screen.getByRole('header', { name: 'Photos are sent to DeepSeek' })).toBeTruthy();
  // The one in the notice.
  await fireEvent.press(screen.getAllByRole('button', { name: 'Enter it myself' }).at(-1)!);
  expect(screen.queryByText('Photos are sent to DeepSeek')).toBeNull();
  expect(screen.getByLabelText('Name')).toBeTruthy();
  expect(mockRequest).not.toHaveBeenCalled();
  expect(mockConsent).not.toHaveBeenCalled();
});

test('agreeing stores the consent and estimates', async () => {
  mockSettings.mockReturnValue(settings(null));
  await render(<AddMeal />);
  await addPhotos('a');
  await press('Estimate');
  await press('Agree and estimate');
  expect(mockConsent).toHaveBeenCalledWith(true);
  expect(mockRequest).toHaveBeenCalledWith(['base64-a'], '');
});

test('an answer fills the form without saving, and Save writes the changed values', async () => {
  await render(<AddMeal />);
  await addPhotos('a');
  await type('Note (optional)', 'two spoons of oil');
  await press('Estimate');
  expect(screen.queryByText('Photos are sent to DeepSeek')).toBeNull();
  expect(mockRequest).toHaveBeenCalledWith(['base64-a'], 'two spoons of oil');
  expect(mockAdd).not.toHaveBeenCalled();
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Estimate ready. 1 food.');
  expect(screen.getByText('Estimated from your photos. Check the foods before you save.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /^Fried rice, 1 plate, 520 kcal, estimated/ }));
  await type('Calories (kcal)', '600');
  expect(screen.queryByRole('button', { name: /estimated/ })).toBeNull();
  await press('Save');
  expect(mockAdd).toHaveBeenCalledWith({
    note: 'two spoons of oil',
    photos: [photo('a')],
    items: [expect.objectContaining({ name: 'Fried rice', kcal: 600, proteinG: 13, isEstimate: false })],
  });
  expect(mockAllow).toHaveBeenCalled();
  expect(mockBack).toHaveBeenCalledTimes(1);
  expect(mockGuard.on).toBe(false);
});

test('asks before a new estimate replaces foods', async () => {
  await render(<AddMeal />);
  await addPhotos('a');
  await press('Estimate');
  await press('Estimate again');
  expect(alert.mock.calls[0][0]).toBe('Replace these foods?');
  expect(mockRequest).toHaveBeenCalledTimes(1);
  await pressAlert('Replace');
  expect(mockRequest).toHaveBeenCalledTimes(2);
});

test('asks before replacing typed foods also before the first estimate', async () => {
  mockSettings.mockReturnValue(settings(null));
  await render(<AddMeal />);
  await addPhotos('a');
  await press('Enter it myself');
  await type('Name', 'Soup');
  await press('Estimate');
  expect(alert.mock.calls[0][0]).toBe('Replace these foods?');
  expect(screen.queryByText('Photos are sent to DeepSeek')).toBeNull();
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
  await render(<AddMeal />);
  await addPhotos('a');
  await press('Enter it myself');
  await press('Estimate');
  expect(alert).not.toHaveBeenCalled();
  expect(mockRequest).toHaveBeenCalled();
});

test('can be cancelled, and a late answer is dropped', async () => {
  let answer: (value: unknown) => void = () => undefined;
  mockRequest.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await render(<AddMeal />);
  await addPhotos('a');
  await press('Estimate');
  expect(screen.getByText('Estimating…')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Remove photo 1' })).toBeNull();
  expect(disabled('Library')).toBe(true);
  await press('Cancel');
  await act(async () => answer({ ok: true, items: [rice], remaining: 1 }));
  expect(screen.queryByText('Estimating…')).toBeNull();
  expect(screen.queryByText('Fried rice')).toBeNull();
  expect(screen.getByLabelText('Meal photo 1')).toBeTruthy();
});

test.each([
  ['invalid_request', 'These photos could not be used. Try another photo.'],
  ['unauthorized', 'Sign in again to get an estimate.'],
  ['no_food', 'No food was found in the photo. Try another photo or enter it yourself.'],
  ['limit_reached', "You have used today's estimates. You can still enter meals yourself."],
  ['unavailable', 'The estimate did not work. Try again or enter it yourself.'],
])('after %s shows the message and keeps photos and note, with typing open', async (reason, message) => {
  mockRequest.mockResolvedValue({ ok: false, reason });
  await render(<AddMeal />);
  await addPhotos('a');
  await type('Note (optional)', 'oil');
  await press('Estimate');
  expect(screen.getByText(message)).toBeTruthy();
  expect(screen.getByLabelText('Meal photo 1')).toBeTruthy();
  expect(screen.getByLabelText('Note (optional)').props.value).toBe('oil');
  expect(screen.getByLabelText('Name')).toBeTruthy();
  expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith(message);
});

test('a failed second estimate keeps the foods', async () => {
  await render(<AddMeal />);
  await addPhotos('a');
  await press('Estimate');
  mockRequest.mockResolvedValue({ ok: false, reason: 'unavailable' });
  await press('Estimate again');
  await pressAlert('Replace');
  expect(screen.getByRole('button', { name: /^Fried rice/ })).toBeTruthy();
});

test('a refused camera explains how to change it and leaves the library usable', async () => {
  const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
  mockTake.mockResolvedValue({ ok: false, reason: 'denied' });
  await render(<AddMeal />);
  await press('Camera');
  expect(screen.getByText('Camera access is off. Turn it on in Settings, or choose a photo instead.')).toBeTruthy();
  await press('Open Settings');
  expect(open).toHaveBeenCalled();
  await addPhotos('a');
  expect(screen.getByLabelText('Meal photo 1')).toBeTruthy();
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
  await render(<AddMeal />);
  await addPhotos('a', 'b', 'c');
  await addPhotos('d', 'e');
  expect(mockPick).toHaveBeenLastCalledWith(1);
  expect(mockDiscard).toHaveBeenCalledWith([photo('e')]);
  expect(screen.getByText('4 of 4 photos')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Library' })).toBeNull();
});

test('deletes the copy of a removed photo', async () => {
  await render(<AddMeal />);
  await addPhotos('a', 'b');
  await press('Remove photo 1');
  expect(mockDiscard).toHaveBeenCalledWith([photo('a')]);
  expect(screen.queryByLabelText('Meal photo 2')).toBeNull();
});

test('shows a photo recovered after Android closed the app', async () => {
  mockRecover.mockResolvedValue([photo('r')]);
  await render(<AddMeal />);
  expect(screen.getByLabelText('Meal photo 1')).toBeTruthy();
});

test('deletes the photos of an abandoned draft', async () => {
  await render(<AddMeal />);
  await addPhotos('a');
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
  await render(<AddMeal />);
  await press('Enter it myself');
  await type('Name', 'Soup');
  await press('Save');
  expect(screen.getByText('Enter calories from 0 to 10,000.')).toBeTruthy();
  expect(screen.getByText('Check Soup: Enter calories from 0 to 10,000.')).toBeTruthy();
  expect(mockAdd).not.toHaveBeenCalled();
});

test('pressing Save twice saves once, and leaving while saving does not delete the photos', async () => {
  let done: (value: unknown) => void = () => undefined;
  mockAdd.mockReturnValue(new Promise((resolve) => (done = resolve)));
  await render(<AddMeal />);
  await addPhotos('a');
  await press('Estimate');
  const save = button('Save');
  await fireEvent.press(save);
  await fireEvent.press(save);
  expect(mockAdd).toHaveBeenCalledTimes(1);
  await screen.unmount();
  expect(mockDiscard).not.toHaveBeenCalledWith([photo('a')]);
  await act(async () => done({ ok: true }));
});

test('keeps everything and allows another try when saving fails', async () => {
  mockAdd.mockRejectedValueOnce(new Error('disk'));
  await render(<AddMeal />);
  await addPhotos('a');
  await press('Estimate');
  await press('Save');
  expect(screen.getByText('The meal could not be saved. Try again.')).toBeTruthy();
  await press('Save');
  expect(mockAdd).toHaveBeenCalledTimes(2);
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('asks before leaving with something unsaved, and not otherwise', async () => {
  await render(<AddMeal />);
  expect(mockGuard.on).toBe(false);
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
  await render(<AddMeal />);
  await press('Enter it myself');
  await type('Name', 'Soup');
  await type('Calories (kcal)', '150');
  await press('Add food');
  expect(screen.getAllByLabelText('Name')).toHaveLength(2);
});
