import { fireEvent, render, screen } from '@testing-library/react-native';
import { CurrencyScreen } from '@/core/money/CurrencyScreen';

jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: ({ children }: { children: React.ReactNode }) => children }));
const mockProfile = jest.fn();
jest.mock('@/core/profile/profile', () => ({ useProfile: () => mockProfile() }));
const mockUpdate = jest.fn();
jest.mock('@/core/profile/useUpdateProfile', () => ({ useUpdateProfile: () => mockUpdate }));

beforeEach(() => jest.clearAllMocks());

test('ticks the chosen currency and saves another', async () => {
  mockProfile.mockReturnValue({ data: { currency: 'SGD' } });
  await render(<CurrencyScreen />);
  expect(screen.getByRole('radio', { name: 'Singapore dollar, SGD' }).props.accessibilityState.checked).toBe(true);
  await fireEvent.press(screen.getByRole('radio', { name: 'Singapore dollar, SGD' }));
  expect(mockUpdate).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('radio', { name: 'Japanese yen, JPY' }));
  expect(mockUpdate).toHaveBeenCalledWith({ currency: 'JPY' });
});

test('ticks nothing before the profile has loaded, and can retry', async () => {
  const refetch = jest.fn();
  mockProfile.mockReturnValue({ data: undefined, isError: true, refetch });
  await render(<CurrencyScreen />);
  expect(screen.queryByRole('radio')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(refetch).toHaveBeenCalled();
});
