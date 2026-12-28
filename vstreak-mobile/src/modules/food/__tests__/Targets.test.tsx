import { fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { Targets } from '@/modules/food/screens/Targets';

const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: mockBack }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }: { children: React.ReactNode }) => children }));
const mockSettings = jest.fn();
const mockSave = jest.fn();
const mockConsent = jest.fn();
const mockMeasurements = jest.fn();
jest.mock('@/modules/food/hooks/useFoodSettings', () => ({
  useFoodSettings: () => mockSettings(),
  useFoodSettingsActions: () => ({ saveTargets: mockSave, setPhotoConsent: mockConsent }),
}));
jest.mock('@/core/body/useBodyMeasurements', () => ({ useBodyMeasurements: () => mockMeasurements() }));

const settings = (kcalTarget: number | null, proteinTargetG: number | null, photoConsentAt: string | null = null) => ({
  data: { kcalTarget, proteinTargetG, photoConsentAt },
});
const value = (label: string) => screen.getByLabelText(label).props.value;
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

beforeEach(() => {
  jest.clearAllMocks();
  mockSettings.mockReturnValue(settings(2000, null));
  mockMeasurements.mockReturnValue({ data: [{ id: 'm', measuredAt: '2026-12-20T08:00:00Z', localDate: '2026-12-20', weightKg: 75 }] });
  mockSave.mockReturnValue({ ok: true });
  jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => undefined);
});

test('has no empty fields to save while loading', async () => {
  mockSettings.mockReturnValue({ data: undefined, isError: false, fetchStatus: 'fetching' });
  await render(<Targets />);
  expect(screen.getByText('Loading…')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
});

test('fills in the suggestion without saving it', async () => {
  await render(<Targets />);
  expect(value('Daily calories (kcal)')).toBe('2000');
  await press('Suggest from my weight');
  expect(value('Daily calories (kcal)')).toBe('2250');
  expect(value('Daily protein (g)')).toBe('120');
  expect(screen.getByText('Suggested, not saved yet.')).toBeTruthy();
  expect(screen.getByText('A rough starting point for keeping your weight. Not medical advice.')).toBeTruthy();
  expect(mockSave).not.toHaveBeenCalled();
});

test('without a bodyweight links to Body stats', async () => {
  mockMeasurements.mockReturnValue({ data: [] });
  await render(<Targets />);
  expect(screen.queryByRole('button', { name: 'Suggest from my weight' })).toBeNull();
  await press('Add your bodyweight to get a suggestion');
  expect(mockPush).toHaveBeenCalledWith('/body-stats');
});

test('saves what is typed, with thousands separators and empty for none', async () => {
  await render(<Targets />);
  await fireEvent.changeText(screen.getByLabelText('Daily calories (kcal)'), '2,200');
  await press('Save');
  expect(mockSave).toHaveBeenCalledWith(2200, null);
  expect(mockBack).toHaveBeenCalled();
});

test.each([
  ['700', '', 'Daily calories must be between 800 and 10,000.'],
  ['abc', '', 'Daily calories must be between 800 and 10,000.'],
  ['', '5', 'Daily protein must be between 10 and 500 g.'],
])('refuses calories "%s" and protein "%s"', async (kcal, protein, message) => {
  await render(<Targets />);
  await fireEvent.changeText(screen.getByLabelText('Daily calories (kcal)'), kcal);
  await fireEvent.changeText(screen.getByLabelText('Daily protein (g)'), protein);
  await press('Save');
  expect(screen.getByText(message)).toBeTruthy();
  expect(mockSave).not.toHaveBeenCalled();
});

test('shows the notice again, with a way to withdraw the consent', async () => {
  mockSettings.mockReturnValue(settings(null, null, '2026-12-01T00:00:00Z'));
  await render(<Targets />);
  expect(screen.getByText('Photos are sent to DeepSeek')).toBeTruthy();
  await press('Withdraw consent');
  expect(mockConsent).toHaveBeenCalledWith(false);
});
