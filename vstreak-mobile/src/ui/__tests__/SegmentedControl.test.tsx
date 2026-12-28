import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { HeatLegend } from '@/ui/HeatLegend';
import { SegmentedControl } from '@/ui/SegmentedControl';

const options = [
  { value: 'week', label: 'This week' },
  { value: 'all', label: 'All-time best' },
] as const;

test('marks the current segment as selected and reports the pressed one', async () => {
  const onChange = jest.fn();
  await render(<SegmentedControl label="Records" options={options} value="week" onChange={onChange} />);
  expect(screen.getByLabelText('Records')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'This week' }).props.accessibilityState).toEqual({ selected: true });
  expect(screen.getByRole('button', { name: 'All-time best' }).props.accessibilityState).toEqual({ selected: false });
  await fireEvent.press(screen.getByRole('button', { name: 'All-time best' }));
  expect(onChange).toHaveBeenCalledWith('all');
});

test('every segment is a 44 pt target', async () => {
  await render(<SegmentedControl label="Records" options={options} value="week" onChange={() => undefined} />);
  for (const segment of screen.getAllByRole('button')) {
    expect(StyleSheet.flatten(segment.props.style).minHeight).toBe(44);
  }
});

test('the legend says what the colours mean', async () => {
  await render(<HeatLegend />);
  expect(screen.getByLabelText('Colour shows intensity, from less to more')).toBeTruthy();
});
