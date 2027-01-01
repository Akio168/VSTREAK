import AsyncStorage from '@react-native-async-storage/async-storage';
import { Appearance, Linking } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import Settings from '@/app/settings';

const mockPush = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const mockReminders = { permission: jest.fn(), ask: jest.fn() };
jest.mock('@/core/reminders/reminders', () => ({
  get reminders() {
    return mockReminders;
  },
}));
const mockCalendar = { available: true, permission: jest.fn(), ask: jest.fn() };
jest.mock('@/core/calendar/phoneCalendar', () => ({
  get phoneCalendar() {
    return mockCalendar;
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/core/auth/AuthProvider', () => ({
  useAuth: () => ({ session: { user: { email: 'a@example.com' } }, signOut: jest.fn() }),
}));
jest.mock('@/core/money/useCurrency', () => ({ useCurrency: () => 'SGD' }));
jest.mock('@/core/auth/deleteAccount', () => ({ deleteAccount: jest.fn() }));
jest.mock('@/core/offline/SyncIndicator', () => ({ SyncIndicator: () => null }));
// Tested with the assistant's preferences.
jest.mock('@/core/assistant/AssistantSettings', () => ({ AssistantSettings: () => null }));
jest.mock('@/modules', () => ({
  registry: {
    assistants: () => [],
    tabs: () => [],
    credits: () => [{ text: 'Data by Example', url: 'https://example.com' }],
  },
}));

beforeEach(() => {
  mockReminders.permission.mockResolvedValue('granted');
  mockReminders.ask.mockReset();
  mockCalendar.available = true;
  mockCalendar.permission.mockResolvedValue('askable');
  mockCalendar.ask.mockReset();
});

test('a credit row opens its address', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await render(<Settings />);
  expect(screen.getByRole('header', { name: 'Credits' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Data by Example' }));
  expect(open).toHaveBeenCalledWith('https://example.com');
  open.mockRestore();
});

test('the Body stats row opens body stats', async () => {
  await render(<Settings />);
  await fireEvent.press(screen.getByRole('button', { name: 'Body stats' }));
  expect(mockPush).toHaveBeenCalledWith('/body-stats');
});

test('the Currency row shows the currency and opens the list', async () => {
  await render(<Settings />);
  await fireEvent.press(screen.getByRole('button', { name: 'Currency, SGD' }));
  expect(mockPush).toHaveBeenCalledWith('/currency');
});

test('choosing Light overrides the phone appearance', async () => {
  const apply = jest.spyOn(Appearance, 'setColorScheme').mockImplementation(() => undefined);
  await render(<Settings />);
  await fireEvent.press(screen.getByText('Light'));
  expect(apply).toHaveBeenCalledWith('light');
  apply.mockRestore();
});

test('the missed notice is on, can be switched off, and asks for permission when switched on', async () => {
  const off = 'Notifications are off for VSTREAK, so this notice will not arrive.';
  mockReminders.permission.mockResolvedValue('denied');
  mockReminders.ask.mockResolvedValue(true);
  await render(<Settings />);
  const toggle = () => screen.getByRole('switch', { name: 'Missed task notice' });
  expect(toggle().props.value).toBe(true);
  expect(screen.getByText(off)).toBeTruthy();
  await fireEvent(toggle(), 'valueChange', false);
  expect(screen.queryByText(off)).toBeNull();
  expect(await AsyncStorage.getItem('missedNotice')).toBe('off');
  expect(mockReminders.ask).not.toHaveBeenCalled();
  await act(async () => fireEvent(toggle(), 'valueChange', true));
  expect(mockReminders.ask).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(off)).toBeNull();
});

const calendarRow = { name: 'Show tasks in phone calendar' };

test('the phone calendar is off, asks for access when switched on, and says when it is refused', async () => {
  const off = 'Calendar access is off for VSTREAK, so your tasks are not updated there.';
  mockCalendar.ask.mockResolvedValue(false);
  await render(<Settings />);
  const toggle = () => screen.getByRole('switch', calendarRow);
  expect(toggle().props.value).toBe(false);
  expect(screen.queryByText(off)).toBeNull();
  await act(async () => fireEvent(toggle(), 'valueChange', true));
  expect(mockCalendar.ask).toHaveBeenCalledTimes(1);
  expect(await AsyncStorage.getItem('phoneCalendar')).toBe('on');
  expect(screen.getByText(off)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Open Settings' })).toBeTruthy();
  await fireEvent(toggle(), 'valueChange', false);
  expect(screen.queryByText(off)).toBeNull();
});

test('there is no phone calendar row where it cannot be reached, as in Expo Go', async () => {
  mockCalendar.available = false;
  await render(<Settings />);
  expect(screen.queryByRole('switch', calendarRow)).toBeNull();
});
