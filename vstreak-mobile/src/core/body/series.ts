import type { BodyMeasurement } from '@/core/body/types';
import { addDays } from '@/core/dates';
import type { ChartPoint } from '@/ui/charts/points';

export const BODYWEIGHT_WINDOW_DAYS = 180;

/** Entries of the last 180 days (today included), oldest first, one point per entry. */
export function bodyweightSeries(measurements: readonly BodyMeasurement[], today: string): ChartPoint[] {
  const from = addDays(today, 1 - BODYWEIGHT_WINDOW_DAYS);
  return measurements
    .filter((m) => m.localDate >= from)
    .map((m) => ({ x: Date.parse(m.measuredAt), value: m.weightKg, label: m.localDate }))
    .sort((a, b) => a.x - b.x);
}
