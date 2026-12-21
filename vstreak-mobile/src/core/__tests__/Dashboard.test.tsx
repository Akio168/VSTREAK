import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { Dashboard } from '@/core/dashboard/Dashboard';
import { createRegistry } from '@/core/modules/registry';

jest.mock('@/core/offline/SyncIndicator', () => ({ SyncIndicator: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

const manifest = (id: string, widgetOrder: number, Widget: () => React.ReactElement) => ({
  id,
  title: id,
  icon: 'x',
  route: id,
  tabOrder: 0,
  widgetOrder,
  DashboardWidget: Widget,
});

let consoleError: jest.SpyInstance;
beforeEach(() => {
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => consoleError.mockRestore());

test('shows an empty state when no module has a widget', async () => {
  await render(<Dashboard registry={createRegistry([])} />);
  expect(screen.getByText('No trackers yet')).toBeTruthy();
});

test('renders widgets in widgetOrder', async () => {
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
