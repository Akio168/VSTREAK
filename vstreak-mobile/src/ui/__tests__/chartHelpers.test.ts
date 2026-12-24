import { describeBars, describeTrend } from '@/ui/charts/describe';
import { barPath, extremes, scalePoints, shortDate, type ChartPoint } from '@/ui/charts/points';

const day = (label: string, value: number): ChartPoint => ({ x: Date.parse(`${label}T00:00:00Z`), value, label });
const kg = (v: number) => `${v} kg`;

test('shortDate', () => {
  expect(shortDate('2026-12-07')).toBe('7 Dec');
});

test('extremes skips the first and last points and flat series', () => {
  const pts = [day('2026-12-01', 5), day('2026-12-02', 9), day('2026-12-03', 1), day('2026-12-04', 6)];
  expect(extremes(pts)).toEqual({ high: 1, low: 2 });
  expect(extremes([day('2026-12-01', 1), day('2026-12-02', 9)])).toEqual({ high: null, low: null });
  expect(extremes([day('2026-12-01', 4), day('2026-12-02', 4), day('2026-12-03', 4)])).toEqual({ high: null, low: null });
});

test('scalePoints spaces by x and inverts values', () => {
  const pts = [day('2026-12-01', 0), day('2026-12-02', 10), day('2026-12-05', 5)];
  expect(scalePoints(pts, 100, 50, 10)).toEqual([
    { x: 10, y: 40 },
    { x: 30, y: 10 },
    { x: 90, y: 25 },
  ]);
});

test('scalePoints centres a flat series and a single x', () => {
  expect(scalePoints([day('2026-12-01', 4), day('2026-12-01', 4)], 100, 50, 10)).toEqual([
    { x: 50, y: 25 },
    { x: 50, y: 25 },
  ]);
});

test('barPath rounds only the top corners', () => {
  expect(barPath(0, 100, 10, 20)).toBe('M0 100 V84 Q0 80 4 80 H6 Q10 80 10 84 V100 Z');
  expect(barPath(0, 100, 10, 2)).toBe('M0 100 V100 Q0 98 2 98 H8 Q10 98 10 100 V100 Z');
});

test('describeTrend', () => {
  expect(describeTrend('Estimated 1RM', [day('2026-10-26', 100), day('2026-12-21', 112)], kg)).toBe(
    'Estimated 1RM rose from 100 kg to 112 kg over 8 weeks',
  );
  expect(describeTrend('Bodyweight', [day('2026-12-01', 80), day('2026-12-06', 78)], kg)).toBe(
    'Bodyweight fell from 80 kg to 78 kg over 5 days',
  );
  expect(describeTrend('Bodyweight', [day('2026-12-01', 80), day('2026-12-02', 80)], kg)).toBe(
    'Bodyweight held at 80 kg over 1 day',
  );
  expect(describeTrend('Bodyweight', [day('2026-12-01', 80)], kg)).toBe('Bodyweight: not enough data for a trend');
});

test('describeBars', () => {
  const pts = [day('2026-12-07', 500), day('2026-12-14', 900), day('2026-12-21', 200)];
  expect(describeBars('Weekly volume', pts, kg)).toBe(
    'Weekly volume over 3 weeks: latest week 200 kg, highest 900 kg in the week of 14 Dec',
  );
  expect(describeBars('Weekly volume', [day('2026-12-21', 0)], kg)).toBe('Weekly volume: nothing to show');
});
