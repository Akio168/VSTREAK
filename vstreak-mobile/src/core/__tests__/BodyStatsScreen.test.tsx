import { Alert } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { BodyStatsScreen } from '@/core/body/BodyStatsScreen';
import type { BodyMeasurement } from '@/core/body/types';
import type { Profile } from '@/core/profile/profile';

const mockProfile = jest.fn();
const mockMeasurements = jest.fn();
const mockAdd = jest.fn();
const mockDelete = jest.fn();
const mockUpdateProfile = jest.fn();

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => mockProfile() }));
jest.mock('@/core/body/useBodyMeasurements', () => ({ useBodyMeasurements: () => mockMeasurements() }));
jest.mock('@/core/body/useBodyweightActions', () => ({
  useBodyweightActions: () => ({ addBodyweight: mockAdd, deleteBodyweight: mockDelete }),
}));
jest.mock('@/core/profile/useUpdateProfile', () => ({ useUpdateProfile: () => mockUpdateProfile }));

const profile: Profile = {
  id: 'u1',
  display_name: null,
  timezone: 'UTC',
  date_of_birth: '1990-05-17',
  gender: 'female',
  height_cm: 172,
  weight_unit: 'kg',
  currency: 'SGD',
};

const entry = (id: string, localDate: string, weightKg: number): BodyMeasurement => ({
  id,
  localDate,
  weightKg,
  measuredAt: `${localDate}T08:00:00.000Z`,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockProfile.mockReturnValue({ data: profile });
  mockMeasurements.mockReturnValue({ data: [] });
  mockAdd.mockReturnValue({ ok: true, measurement: entry('new', '2026-12-21', 70) });
});

test('prefills height and date of birth from the profile', async () => {
  await render(<BodyStatsScreen />);
  expect(screen.getByLabelText('Height (cm)').props.value).toBe('172');
  expect(screen.getByPlaceholderText('YYYY-MM-DD').props.value).toBe('1990-05-17');
});

test('does not overwrite typed text when the profile arrives late', async () => {
  mockProfile.mockReturnValue({ data: undefined });
  const { rerender } = await render(<BodyStatsScreen />);
  await fireEvent.changeText(screen.getByLabelText('Height (cm)'), '181');
  mockProfile.mockReturnValue({ data: profile });
  await rerender(<BodyStatsScreen />);
  expect(screen.getByLabelText('Height (cm)').props.value).toBe('181');
  expect(screen.getByPlaceholderText('YYYY-MM-DD').props.value).toBe('1990-05-17');
});

test('an invalid height shows the message and does not save; a valid one saves', async () => {
  await render(<BodyStatsScreen />);
  await fireEvent.changeText(screen.getByLabelText('Height (cm)'), '30');
  await fireEvent.press(screen.getByText('Save height'));
  expect(screen.getByText('Height must be between 50 and 260 cm.')).toBeTruthy();
  expect(mockUpdateProfile).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('Height (cm)'), '180.5');
  await fireEvent.press(screen.getByText('Save height'));
  expect(mockUpdateProfile).toHaveBeenCalledWith({ height_cm: 180.5 });
  expect(screen.queryByText('Height must be between 50 and 260 cm.')).toBeNull();
});

test('date of birth is validated and saved trimmed', async () => {
  await render(<BodyStatsScreen />);
  await fireEvent.changeText(screen.getByPlaceholderText('YYYY-MM-DD'), '1990-02-30');
  await fireEvent.press(screen.getByText('Save date of birth'));
  expect(screen.getByText('Enter a real date.')).toBeTruthy();
  expect(mockUpdateProfile).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByPlaceholderText('YYYY-MM-DD'), ' 1991-01-02 ');
  await fireEvent.press(screen.getByText('Save date of birth'));
  expect(mockUpdateProfile).toHaveBeenCalledWith({ date_of_birth: '1991-01-02' });
});

test('gender and unit buttons save immediately', async () => {
  await render(<BodyStatsScreen />);
  await fireEvent.press(screen.getByText('Male'));
  expect(mockUpdateProfile).toHaveBeenCalledWith({ gender: 'male' });
  await fireEvent.press(screen.getByText('lb'));
  expect(mockUpdateProfile).toHaveBeenCalledWith({ weight_unit: 'lb' });
});

test('adding a bodyweight converts from the display unit and clears the field', async () => {
  mockProfile.mockReturnValue({ data: { ...profile, weight_unit: 'lb' } });
  await render(<BodyStatsScreen />);
  await fireEvent.changeText(screen.getByLabelText('Weight (lb)'), '150');
  await fireEvent.press(screen.getByText('Add entry'));
  expect(mockAdd).toHaveBeenCalledWith(68.039);
  expect(screen.getByLabelText('Weight (lb)').props.value).toBe('');
});

test('an invalid bodyweight shows a message and does not add', async () => {
  await render(<BodyStatsScreen />);
  await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), 'abc');
  await fireEvent.press(screen.getByText('Add entry'));
  expect(screen.getByText('Enter a valid weight.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Weight (kg)'), '10');
  await fireEvent.press(screen.getByText('Add entry'));
  expect(screen.getByText('Bodyweight must be between 20 and 500 kg.')).toBeTruthy();
  expect(mockAdd).not.toHaveBeenCalled();
});

test('lists entries newest first and deletes only after confirmation', async () => {
  const older = entry('a', '2026-12-10', 81);
  const newer = entry('b', '2026-12-20', 80);
  mockMeasurements.mockReturnValue({ data: [older, newer] });
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  try {
    await render(<BodyStatsScreen />);
    const rows = screen.getAllByTestId('bodyweight-entry').map((n) => n.props.children);
    expect(rows).toEqual(['80 kg · 2026-12-20', '81 kg · 2026-12-10']);
    await fireEvent.press(screen.getAllByText('Delete')[0]);
    expect(mockDelete).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledTimes(1);
    expect(alert.mock.calls[0][0]).toBe('Delete entry?');
    expect(alert.mock.calls[0][1]).toBe('80 kg · 2026-12-20');
    const buttons = alert.mock.calls[0][2] as { text: string; style?: string; onPress?: () => void }[];
    buttons.find((b) => b.style === 'cancel')?.onPress?.();
    expect(mockDelete).not.toHaveBeenCalled();
    buttons.find((b) => b.style === 'destructive')?.onPress?.();
    expect(mockDelete).toHaveBeenCalledWith(newer);
  } finally {
    alert.mockRestore();
  }
});

describe('bodyweight chart', () => {
  beforeEach(() => jest.useFakeTimers({ now: new Date('2026-12-24T12:00:00.000Z') }));
  afterEach(() => jest.useRealTimers());

  test('charts bodyweight over time', async () => {
    mockMeasurements.mockReturnValue({ data: [entry('a', '2026-12-10', 72), entry('b', '2026-12-24', 70)] });
    await render(<BodyStatsScreen />);
    expect(screen.getByLabelText('Bodyweight fell from 72 kg to 70 kg over 2 weeks')).toBeTruthy();
  });

  test('asks for more entries with only one', async () => {
    mockMeasurements.mockReturnValue({ data: [entry('a', '2026-12-10', 72)] });
    await render(<BodyStatsScreen />);
    expect(screen.getByText('Add a few more entries to see a trend')).toBeTruthy();
  });
});

test('shows no empty-state text while the measurements have not loaded', async () => {
  mockMeasurements.mockReturnValue({ data: undefined });
  await render(<BodyStatsScreen />);
  expect(screen.queryByText('No entries yet.')).toBeNull();
  expect(screen.queryByText('Add a few more entries to see a trend')).toBeNull();
});
