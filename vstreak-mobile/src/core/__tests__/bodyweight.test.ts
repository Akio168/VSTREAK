import { bodyweightOn } from '@/core/body/bodyweight';
import type { BodyMeasurement } from '@/core/body/types';

const m = (id: string, localDate: string, weightKg: number, time = '08:00:00'): BodyMeasurement => ({
  id,
  localDate,
  weightKg,
  measuredAt: `${localDate}T${time}.000Z`,
});

test('no measurements means unknown', () => {
  expect(bodyweightOn([], '2026-12-21')).toBeNull();
});

test('uses the latest measurement on or before the date', () => {
  const list = [m('a', '2026-12-01', 82), m('b', '2026-12-10', 81), m('c', '2026-12-20', 80)];
  expect(bodyweightOn(list, '2026-12-15')).toBe(81);
  expect(bodyweightOn(list, '2026-12-20')).toBe(80);
  expect(bodyweightOn(list, '2026-12-31')).toBe(80);
});

test('ignores measurements after the date, and is unknown when all are later', () => {
  expect(bodyweightOn([m('a', '2026-12-10', 81)], '2026-12-09')).toBeNull();
});

test('on the same day the later measurement wins, whatever the input order', () => {
  const morning = m('a', '2026-12-10', 81, '07:00:00');
  const evening = m('b', '2026-12-10', 80.5, '19:00:00');
  expect(bodyweightOn([morning, evening], '2026-12-10')).toBe(80.5);
  expect(bodyweightOn([evening, morning], '2026-12-10')).toBe(80.5);
});
