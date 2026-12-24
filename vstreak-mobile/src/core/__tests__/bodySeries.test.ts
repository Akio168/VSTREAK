import { bodyweightSeries } from '@/core/body/series';

const entry = (measuredAt: string, weightKg: number) => ({
  id: measuredAt,
  measuredAt,
  localDate: measuredAt.slice(0, 10),
  weightKg,
});

test('keeps the last 180 days, one point per entry, oldest first', () => {
  const points = bodyweightSeries(
    [
      entry('2026-12-24T09:00:00.000Z', 80),
      entry('2026-12-24T07:00:00.000Z', 81),
      entry('2026-06-28T07:00:00.000Z', 90),
      entry('2026-06-27T07:00:00.000Z', 95),
    ],
    '2026-12-24',
  );
  expect(points.map((p) => p.value)).toEqual([90, 81, 80]);
  expect(points[1].x).toBe(Date.parse('2026-12-24T07:00:00.000Z'));
});

test('no entries gives no points', () => {
  expect(bodyweightSeries([], '2026-12-24')).toEqual([]);
});
