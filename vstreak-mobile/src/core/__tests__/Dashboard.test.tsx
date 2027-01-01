import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Dashboard } from '@/core/dashboard/Dashboard';
import { BurnedTodayValue } from '@/core/energy/burnedToday';
import { createRegistry } from '@/core/modules/registry';

jest.mock('@/core/offline/SyncIndicator', () => ({ SyncIndicator: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

const mockProfile = jest.fn();
jest.mock('@/core/profile/profile', () => ({ useProfile: () => mockProfile() }));
// useFocusEffect runs its callback while the screen is focused; in tests the screen is always focused.
jest.mock('expo-router', () => {
  const React = require('react');
  return {
    useRouter: () => ({ push: mockPush }),
    useFocusEffect: (callback: () => void | (() => void)) => React.useEffect(callback, [callback]),
  };
});
const mockPush = jest.fn();

const manifest = (id: string, order: number, Widget: () => React.ReactElement) => ({
  id,
  title: id,
  icon: 'x',
  route: id,
  tabOrder: 0,
  widgets: [{ id, order, title: id, Component: Widget }],
});

let consoleError: jest.SpyInstance;
beforeEach(() => {
  mockProfile.mockReturnValue({ data: { timezone: 'UTC' } });
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => consoleError.mockRestore());

test('shows an empty state when no module has a widget', async () => {
  await render(<Dashboard registry={createRegistry([])} />);
  expect(screen.getByText('No trackers yet')).toBeTruthy();
});

test('shows the title and the date in the profile time zone', async () => {
  jest.useFakeTimers();
  // Already Saturday in Tokyo.
  jest.setSystemTime(new Date('2026-12-25T20:00:00.000Z'));
  mockProfile.mockReturnValue({ data: { timezone: 'Asia/Tokyo' } });
  await render(<Dashboard registry={createRegistry([])} />);
  expect(screen.getByText('Today')).toBeTruthy();
  expect(screen.getByText('Saturday 26 December')).toBeTruthy();
  jest.useRealTimers();
});

test('renders widgets by order', async () => {
  const registry = createRegistry([
    manifest('second', 2, () => <Text>Second widget</Text>),
    manifest('first', 1, () => <Text>First widget</Text>),
  ]);
  await render(<Dashboard registry={registry} />);
  const labels = screen.getAllByText(/widget$/).map((n) => n.props.children);
  expect(labels).toEqual(['First widget', 'Second widget']);
});

test('a failing widget shows its own error and does not break the others', async () => {
  const Broken = () => {
    throw new Error('boom');
  };
  const registry = createRegistry([
    manifest('broken', 1, Broken as () => React.ReactElement),
    manifest('fine', 2, () => <Text>Fine widget</Text>),
  ]);
  await render(<Dashboard registry={registry} />);
  expect(screen.getByText('Fine widget')).toBeTruthy();
  expect(screen.getByText('Something went wrong.')).toBeTruthy();
});

test('Retry re-renders the widget', async () => {
  let shouldThrow = true;
  const Flaky = () => {
    if (shouldThrow) throw new Error('boom');
    return <Text>Recovered widget</Text>;
  };
  const registry = createRegistry([manifest('flaky', 1, Flaky as () => React.ReactElement)]);
  await render(<Dashboard registry={registry} />);
  expect(screen.getByText('Something went wrong.')).toBeTruthy();
  expect(screen.queryByText('Recovered widget')).toBeNull();
  shouldThrow = false;
  await fireEvent.press(screen.getByText('Retry'));
  expect(screen.getByText('Recovered widget')).toBeTruthy();
  expect(screen.queryByText('Something went wrong.')).toBeNull();
});

test('widgets can read the burned calories of the module that supplies them', async () => {
  const supplier = {
    ...manifest('supplier', 1, () => <Text>Supplier widget</Text>),
    BurnedToday: ({ children }: React.ComponentProps<typeof BurnedTodayValue>) => <>{children({ kcal: 280, missing: 'none' })}</>,
  };
  const reader = manifest('reader', 2, () => (
    <BurnedTodayValue>{(burned) => <Text>{`${burned?.kcal} kcal burned`}</Text>}</BurnedTodayValue>
  ));
  await render(<Dashboard registry={createRegistry([supplier, reader])} />);
  expect(screen.getByText('280 kcal burned')).toBeTruthy();
});

test('the assistant button opens the assistant, from no module', async () => {
  await render(<Dashboard registry={createRegistry([])} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Assistant' }));
  expect(mockPush).toHaveBeenCalledWith('/assistant');
});

test('the profile button opens Settings', async () => {
  await render(<Dashboard registry={createRegistry([])} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Settings' }));
  expect(mockPush).toHaveBeenCalledWith('/settings');
});

test("offers a module's action over the content, with the module's screens behind what it opens", async () => {
  const logger = { ...manifest('logger', 1, () => <Text>Logger widget</Text>), action: { label: 'Log meal', icon: { ion: 'x' }, route: '/food/add' } };
  await render(<Dashboard registry={createRegistry([logger])} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Log meal' }));
  expect(mockPush).toHaveBeenCalledWith('/food/add', { withAnchor: true });
});
