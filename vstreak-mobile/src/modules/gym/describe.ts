import type { PrEvent } from '@/modules/gym/pr';
import { formatWeight, type WeightUnit } from '@/modules/gym/units';

/** One-line text for a PR banner or list row. */
export function describePr(event: PrEvent, unit: WeightUnit): string {
  if (event.kind === 'e1rm') {
    return `New estimated 1RM: ${formatWeight(event.value, unit)} (+${formatWeight(event.value - event.previous, unit)})`;
  }
  if (event.unit === 'reps') {
    return `New rep record: ${event.value} reps (+${event.value - (event.previous ?? 0)})`;
  }
  if (event.previous === null) {
    return `First at ${event.reps} reps: ${formatWeight(event.value, unit)}`;
  }
  return `New ${event.reps}-rep max: ${formatWeight(event.value, unit)} (+${formatWeight(event.value - event.previous, unit)})`;
}
