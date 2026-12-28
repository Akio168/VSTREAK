import { fireEvent, render, screen } from '@testing-library/react-native';
import { Dimensions } from 'react-native';
import { PaceChart } from '@/ui/charts/PaceChart';
import { PairedBars } from '@/ui/charts/PairedBars';
import { niceCeiling } from '@/ui/charts/points';

// The test window starts at a text scale of 2.
const window = Dimensions.get('window');
const textSize = (fontScale: number) => jest.spyOn(Dimensions, 'get').mockReturnValue({ ...window, fontScale });
beforeEach(() => textSize(1));
afterEach(() => jest.restoreAllMocks());

const money = (v: number) => `$${v}`;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const rows = (values: [number, number][]) => values.map(([a, b], i) => ({ label: MONTHS[i], a, b }));
const year = rows(MONTHS.map((_, i) => [1800 + i * 50, 900] as [number, number]));

const bars = (data: ReturnType<typeof rows>) => (
  <PairedBars
    data={data}
    aName="Earned"
    bName="Spent"
    aColor="#000000"
    bColor="#12804A"
    summary="earned and spent"
    format={money}
  />
);
const pace = (daily: { day: number; spent: number }[], budget = 900) => (
  <PaceChart daily={daily} days={31} budget={budget} startLabel="1 Dec" endLabel="31 Dec" summary="pace" />
);
const layout = (label: string, width: number) =>
  fireEvent(screen.getByLabelText(label), 'layout', { nativeEvent: { layout: { width } } });
/** Every number of a path, as x and y pairs. For paths made of M and L only. */
const vertices = (testID: string) => {
  const n = (String(screen.getByTestId(testID).props.d).match(/-?[\d.]+/g) ?? []).map(Number);
  return Array.from({ length: n.length / 2 }, (_, i) => ({ x: n[2 * i], y: n[2 * i + 1] }));
};
/** Left and right edge of each column drawn by `barPath`. */
const columns = () =>
  screen.queryAllByTestId('paired-bar').map((bar) => {
    const d = String(bar.props.d);
    return { left: Number(/^M([\d.]+)/.exec(d)![1]), right: Number(/H[\d.]+ Q([\d.]+)/.exec(d)![1]) };
  });

test.each([
  [0, 0],
  [1, 1],
  [3, 5],
  [1800, 2000],
  [2300, 2500],
  [230000, 250000],
  [999_999_999_999, 1_000_000_000_000],
])('a scale for %d ends at %d', (max, ceiling) => {
  expect(niceCeiling(max)).toBe(ceiling);
});

test('paired bars read one sentence, name both series with their side and label the scale', async () => {
  await render(bars(rows([[1800, 900], [2300, 870]])));
  expect(screen.getByLabelText('earned and spent').props.accessible).toBe(true);
  expect(screen.getByText('Earned (left)')).toBeTruthy();
  expect(screen.getByText('Spent (right)')).toBeTruthy();
  expect(screen.getByText('$2500')).toBeTruthy();
  expect(screen.getByText('Feb')).toBeTruthy();
  expect(screen.getAllByTestId('paired-bar')).toHaveLength(4);
});

test.each([270, 310])('12 months fit a width of %d without overlapping', async (width) => {
  await render(bars(year));
  await layout('earned and spent', width);
  const drawn = columns();
  expect(drawn).toHaveLength(24);
  expect(drawn[0].left).toBeGreaterThanOrEqual(0);
  expect(drawn[23].right).toBeLessThanOrEqual(width);
  drawn.slice(1).forEach((c, i) => expect(c.left).toBeGreaterThan(drawn[i].right));
  expect(screen.getAllByText('J')).toHaveLength(3);
});

test('months are initials at large text sizes', async () => {
  textSize(2);
  await render(bars(rows([[1, 1]])));
  expect(screen.getByText('J')).toBeTruthy();
});

test('paired bars draw one month, and nothing for a zero side', async () => {
  await render(bars(rows([[1800, 0]])));
  expect(screen.getAllByTestId('paired-bar')).toHaveLength(1);
});

test('paired bars with only zeros keep the months and show no scale', async () => {
  await render(bars(rows([[0, 0], [0, 0]])));
  expect(screen.queryByTestId('paired-bar')).toBeNull();
  expect(screen.queryByText('$0')).toBeNull();
  expect(screen.getByText('Jan')).toBeTruthy();
});

test('paired bars with no months draw nothing', async () => {
  await render(bars([]));
  expect(screen.queryByLabelText('earned and spent')).toBeNull();
});

test('pace line starts at zero and ends on today, below a budget line that reaches month end', async () => {
  await render(pace([{ day: 1, spent: 450 }]));
  await layout('pace', 310);
  expect(screen.getByLabelText('pace').props.accessible).toBe(true);
  expect(vertices('pace-budget')).toEqual([{ x: 4, y: 104 }, { x: 306, y: 6 }]);
  const [origin, today] = vertices('pace-spent');
  expect(origin).toEqual({ x: 4, y: 104 });
  expect(today.x).toBeCloseTo(4 + 302 / 31);
  expect(today.y).toBeCloseTo(55);
  expect(screen.getByText('1 Dec')).toBeTruthy();
  expect(screen.getByText('31 Dec')).toBeTruthy();
});

test('pace chart stays inside its plot when spending passes the budget', async () => {
  await render(pace([{ day: 1, spent: 300 }, { day: 31, spent: 1800 }]));
  await layout('pace', 310);
  expect(vertices('pace-spent')[2]).toEqual({ x: 306, y: 6 });
  expect(vertices('pace-budget')[1]).toEqual({ x: 306, y: 55 });
});

test('pace chart with nothing spent is a flat line at zero', async () => {
  await render(pace([{ day: 1, spent: 0 }, { day: 2, spent: 0 }]));
  expect(vertices('pace-spent').map((p) => p.y)).toEqual([104, 104, 104]);
});

test('pace chart with no days draws only the budget', async () => {
  await render(pace([]));
  expect(screen.getByTestId('pace-budget')).toBeTruthy();
  expect(screen.queryByTestId('pace-spent')).toBeNull();
  expect(screen.queryByTestId('pace-today')).toBeNull();
});
