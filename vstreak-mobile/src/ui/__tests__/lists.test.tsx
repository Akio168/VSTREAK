import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { ChipRow } from '@/ui/ChipRow';
import { DisclosureRow, List, ListRow } from '@/ui/List';
import { ListScreen } from '@/ui/ListScreen';
import { SearchField } from '@/ui/SearchField';
import { SectionHeader } from '@/ui/SectionHeader';

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: (props: object) => <View testID="safe-area" {...props} /> };
});

test('a row with onPress is a button named by its title and value', async () => {
  const onPress = jest.fn();
  await render(<ListRow title="History" value="12" onPress={onPress} />);
  await fireEvent.press(screen.getByRole('button', { name: 'History, 12' }));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('a row without onPress is not a button', async () => {
  await render(<ListRow title="Today" value="80 kg" />);
  expect(screen.getByText('80 kg')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});

test('an accessory stays reachable beside a pressable row', async () => {
  const onRow = jest.fn();
  const onDetails = jest.fn();
  await render(
    <ListRow
      title="Dip"
      onPress={onRow}
      accessory={
        <Text accessibilityRole="button" onPress={onDetails}>
          Details
        </Text>
      }
    />,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Details' }));
  expect(onDetails).toHaveBeenCalledTimes(1);
  expect(onRow).not.toHaveBeenCalled();
});

test('a list draws separators only between the rows it shows', async () => {
  await render(
    <List>
      <ListRow title="History" />
      {false}
      {null}
      <ListRow title="Progress" />
      <ListRow title="Body stats" />
    </List>,
  );
  expect(screen.getAllByTestId('list-separator')).toHaveLength(2);
});

test('a disclosure row shows its content after a press', async () => {
  await render(
    <DisclosureRow title="PRs this week" subtitle="Since Monday" value="2">
      <Text>Bench press</Text>
    </DisclosureRow>,
  );
  const header = screen.getByRole('button', { name: 'PRs this week, Since Monday, 2' });
  expect(header.props.accessibilityState.expanded).toBe(false);
  expect(screen.queryByText('Bench press')).toBeNull();
  await fireEvent.press(header);
  expect(screen.getByText('Bench press')).toBeTruthy();
  expect(screen.getByRole('button', { name: /PRs this week/ }).props.accessibilityState.expanded).toBe(true);
});

test('a disclosure row with nothing to show is not a button', async () => {
  await render(
    <DisclosureRow title="PRs this week" subtitle="No PRs yet this week.">
      {[]}
    </DisclosureRow>,
  );
  expect(screen.getByText('No PRs yet this week.')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});

test('a section header has an optional action', async () => {
  const onPress = jest.fn();
  await render(<SectionHeader title="Exercises" action={{ label: 'Add', onPress }} />);
  expect(screen.getByRole('header', { name: 'Exercises' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Add' }));
  expect(onPress).toHaveBeenCalledTimes(1);
});

test('the search field is named by its placeholder and can be cleared', async () => {
  const onChangeText = jest.fn();
  const { rerender } = await render(<SearchField value="" onChangeText={onChangeText} placeholder="Search exercises" />);
  expect(screen.queryByRole('button', { name: 'Clear search' })).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Search exercises'), 'press');
  expect(onChangeText).toHaveBeenLastCalledWith('press');
  await rerender(<SearchField value="press" onChangeText={onChangeText} placeholder="Search exercises" />);
  await fireEvent.press(screen.getByRole('button', { name: 'Clear search' }));
  expect(onChangeText).toHaveBeenLastCalledWith('');
});

test('chips mark the chosen one and report the pressed value', async () => {
  const onChange = jest.fn();
  await render(
    <ChipRow
      label="Equipment"
      value="all"
      onChange={onChange}
      options={[
        { value: 'all', label: 'All' },
        { value: 'machine', label: 'Machines' },
      ]}
    />,
  );
  expect(screen.getByRole('button', { name: 'All' }).props.accessibilityState.selected).toBe(true);
  expect(screen.getByRole('button', { name: 'Machines' }).props.accessibilityState.selected).toBe(false);
  await fireEvent.press(screen.getByRole('button', { name: 'Machines' }));
  expect(onChange).toHaveBeenCalledWith('machine');
});

const listScreen = (data: readonly string[], inStack?: boolean) => (
  <ListScreen
    data={data}
    inStack={inStack}
    keyExtractor={(item) => item}
    renderItem={(item, index) => <Text>{`${index + 1}. ${item}`}</Text>}
    header={<Text>Header</Text>}
    footer={<Text>Footer</Text>}
    empty={<Text>Nothing found</Text>}
  />
);

test('a list screen shows header, rows and footer', async () => {
  await render(listScreen(['Dip', 'Pull-up']));
  for (const text of ['Header', '1. Dip', '2. Pull-up', 'Footer']) expect(screen.getByText(text)).toBeTruthy();
  expect(screen.queryByText('Nothing found')).toBeNull();
  expect(screen.getByTestId('safe-area').props.edges).toContain('top');
});

test('an empty list screen keeps its header', async () => {
  await render(listScreen([]));
  expect(screen.getByText('Header')).toBeTruthy();
  expect(screen.getByText('Nothing found')).toBeTruthy();
});

test('a list screen in a stack leaves the top edge to the header', async () => {
  await render(listScreen(['Dip'], true));
  expect(screen.getByTestId('safe-area').props.edges).not.toContain('top');
});
