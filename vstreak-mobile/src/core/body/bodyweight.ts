import type { BodyMeasurement } from '@/core/body/types';

/** The latest measurement on or before the date (ties broken by time), or null when there is none. */
export function bodyweightOn(measurements: readonly BodyMeasurement[], localDate: string): number | null {
  let best: BodyMeasurement | null = null;
  for (const m of measurements) {
    if (m.localDate > localDate) continue;
    if (
      best === null ||
      m.localDate > best.localDate ||
      (m.localDate === best.localDate && Date.parse(m.measuredAt) > Date.parse(best.measuredAt))
    ) {
      best = m;
    }
  }
  return best ? best.weightKg : null;
}
