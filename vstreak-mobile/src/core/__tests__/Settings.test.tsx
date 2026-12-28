import { Appearance, Linking } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import Settings from '@/app/settings';

const mockPush = jest.fn();

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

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
jest.mock('@/modules', () => ({
  registry: { credits: () => [{ text: 'Data by Example', url: 'https://example.com' }] },
}));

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
