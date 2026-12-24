import { fireEvent, render, screen } from '@testing-library/react-native';
import { BarChart } from '@/ui/charts/BarChart';
import { LineChart } from '@/ui/charts/LineChart';
import type { ChartPoint } from '@/ui/charts/points';
import { Dimensions, StyleSheet } from 'react-native';

const day = (label: string, value: number): ChartPoint => ({ x: Date.parse(`${label}T00:00:00Z`), value, label });
const kg = (v: number) => `${v} kg`;
const series = [day('2026-12-01', 100), day('2026-12-08', 120), day('2026-12-15', 90), day('2026-12-21', 110)];

test('line chart labels first, last, high and low, and reads its summary', async () => {
  await render(<LineChart points={series} format={kg} summary="trend summary" emptyText="nothing yet" />);
  expect(screen.getByLabelText('trend summary')).toBeTruthy();
  expect(screen.getByText('100 kg · 1 Dec')).toBeTruthy();
  expect(screen.getByText('110 kg · 21 Dec')).toBeTruthy();
  expect(screen.getByText('120 kg')).toBeTruthy();
  expect(screen.getByText('90 kg')).toBeTruthy();
});

test('line chart keeps working after it is measured', async () => {
  await render(<LineChart points={series} format={kg} summary="trend summary" emptyText="nothing yet" />);
  await fireEvent(screen.getByLabelText('trend summary'), 'layout', { nativeEvent: { layout: { width: 200 } } });
  expect(screen.getByTestId('chart-line')).toBeTruthy();
  expect(screen.getByTestId('chart-plot').props.bbWidth).toBe(200);
});

test('chart labels get more room at large system text sizes', async () => {
  const window = Dimensions.get('window');
  const spy = jest.spyOn(Dimensions, 'get').mockReturnValue({ ...window, fontScale: 2 });
  await render(<LineChart points={series} format={kg} summary="trend summary" emptyText="nothing yet" />);
  expect(StyleSheet.flatten(screen.getByTestId('chart-band-high').props.style).height).toBe(32);
  expect(StyleSheet.flatten(screen.getByTestId('chart-band-low').props.style).height).toBe(32);
  expect(StyleSheet.flatten(screen.getByText('120 kg').props.style).width).toBe(176);
  spy.mockRestore();
});

test('line chart with one point shows the empty text', async () => {
  await render(<LineChart points={[series[0]]} format={kg} summary="trend summary" emptyText="nothing yet" />);
  expect(screen.getByText('nothing yet')).toBeTruthy();
  expect(screen.queryByLabelText('trend summary')).toBeNull();
});

test('bar chart draws one bar per non-zero value and labels zeros as zero', async () => {
  const weeks = [day('2026-12-07', 0), day('2026-12-14', 500), day('2026-12-21', 200)];
  await render(<BarChart points={weeks} format={kg} summary="bar summary" emptyText="no weeks" />);
  expect(screen.getAllByTestId('chart-bar')).toHaveLength(2);
  expect(screen.getByText('0 kg · 7 Dec')).toBeTruthy();
  expect(screen.getByText('200 kg · 21 Dec')).toBeTruthy();
  expect(screen.getByText('500 kg')).toBeTruthy();
});

test('bar chart with only zeros shows the empty text', async () => {
  await render(<BarChart points={[day('2026-12-21', 0)]} format={kg} summary="bar summary" emptyText="no weeks" />);
  expect(screen.getByText('no weeks')).toBeTruthy();
});
