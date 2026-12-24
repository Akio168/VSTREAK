import { fireEvent, render, screen } from '@testing-library/react-native';
import { Progress } from '@/modules/gym/screens/Progress';
import type { GymSession, GymSet } from '@/modules/gym/types';

const mockPush = jest.fn();
const mockHistory = jest.fn();
const mockSessions = jest.fn();
const mockMeasurements = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('@/modules/gym/hooks/useGymHistory', () => ({ useGymHistory: () => mockHistory() }));
jest.mock('@/modules/gym/hooks/useGymSessions', () => ({ useGymSessions: () => mockSessions() }));
jest.mock('@/core/body/useBodyMeasurements', () => ({ useBodyMeasurements: () => mockMeasurements() }));
jest.mock('@/core/profile/profile', () => ({ useProfile: () => ({ data: { timezone: 'UTC', weight_unit: 'kg' } }) }));

const set: GymSet = {
  id: 'a',
  sessionId: 's',
  exerciseId: 'e',
  weightKg: 100,
  reps: 5,
  isWarmup: false,
  performedAt: '2026-12-22T10:00:00.000Z',
  localDate: '2026-12-22',
  createdAt: '2026-12-22T10:00:00.000Z',
};
const session: GymSession = {
  id: 's',
  localDate: '2026-12-22',
  startedAt: '2026-12-22T10:00:00.000Z',
  endedAt: '2026-12-22T11:00:00.000Z',
  mode: 'manual',
  caloriesKcal: null,
  caloriesSource: null,
};
const weighIn = { id: 'm', measuredAt: '2026-12-01T08:00:00.000Z', localDate: '2026-12-01', weightKg: 80 };

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-12-24T12:00:00.000Z') });
  jest.clearAllMocks();
  mockHistory.mockReturnValue({ data: [set] });
  mockSessions.mockReturnValue({ data: [session] });
  mockMeasurements.mockReturnValue({ data: [weighIn] });
});
afterEach(() => {
  jest.useRealTimers();
});

test('charts weekly volume and calories', async () => {
  await render(<Progress />);
  expect(
    screen.getByLabelText('Weekly volume over 12 weeks: latest week 500 kg, highest 500 kg in the week of 21 Dec'),
  ).toBeTruthy();
  expect(
    screen.getByLabelText('Weekly calories over 12 weeks: latest week 280 kcal, highest 280 kcal in the week of 21 Dec'),
  ).toBeTruthy();
  expect(screen.queryByText('Body stats')).toBeNull();
});

test('asks for bodyweight when calories cannot be estimated', async () => {
  mockMeasurements.mockReturnValue({ data: [] });
  await render(<Progress />);
  expect(screen.getByText('Add your bodyweight to see calories.')).toBeTruthy();
  expect(screen.queryByText('No calories in the last 12 weeks.')).toBeNull();
  await fireEvent.press(screen.getByText('Body stats'));
  expect(mockPush).toHaveBeenCalledWith('/body-stats');
});

test('explains older workouts without a bodyweight', async () => {
  mockMeasurements.mockReturnValue({ data: [{ ...weighIn, localDate: '2026-12-23' }] });
  await render(<Progress />);
  expect(screen.getByText('Some workouts have no bodyweight on or before their date, so their calories are not counted.')).toBeTruthy();
  expect(screen.queryByText('No calories in the last 12 weeks.')).toBeNull();
});

test('keeps the calories chart when only some workouts lack a bodyweight', async () => {
  const later = { ...session, id: 's2', localDate: '2026-12-23', startedAt: '2026-12-23T10:00:00.000Z', endedAt: '2026-12-23T11:00:00.000Z' };
  mockSessions.mockReturnValue({ data: [session, later] });
  mockHistory.mockReturnValue({ data: [set, { ...set, id: 'b', sessionId: 's2', localDate: '2026-12-23' }] });
  mockMeasurements.mockReturnValue({ data: [{ ...weighIn, localDate: '2026-12-23' }] });
  await render(<Progress />);
  expect(
    screen.getByLabelText('Weekly calories over 12 weeks: latest week 280 kcal, highest 280 kcal in the week of 21 Dec'),
  ).toBeTruthy();
  expect(screen.getByText('Some workouts have no bodyweight on or before their date, so their calories are not counted.')).toBeTruthy();
});

test('shows empty states with no training', async () => {
  mockHistory.mockReturnValue({ data: [] });
  mockSessions.mockReturnValue({ data: [] });
  await render(<Progress />);
  expect(screen.getByText('No weighted sets in the last 12 weeks.')).toBeTruthy();
  expect(screen.getByText('No calories in the last 12 weeks.')).toBeTruthy();
});

test('shows loading, not zeros or prompts, before data arrives', async () => {
  mockHistory.mockReturnValue({ data: undefined });
  mockMeasurements.mockReturnValue({ data: undefined });
  await render(<Progress />);
  expect(screen.getAllByText('Loading…')).toHaveLength(2);
  expect(screen.queryByText('No weighted sets in the last 12 weeks.')).toBeNull();
  expect(screen.queryByText('Add your bodyweight to see calories.')).toBeNull();
});

test('does not claim there was no training after only bodyweight sets', async () => {
  mockHistory.mockReturnValue({ data: [{ ...set, weightKg: null }] });
  await render(<Progress />);
  expect(screen.getByText('No weighted sets in the last 12 weeks.')).toBeTruthy();
  expect(screen.queryByText('No training in the last 12 weeks.')).toBeNull();
});
