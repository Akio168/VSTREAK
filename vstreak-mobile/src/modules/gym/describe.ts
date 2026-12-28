import { dayLabel } from '@/core/dates';
import type { PrEvent } from '@/modules/gym/pr';
import type { AllTimeRecord } from '@/modules/gym/records';
import type { GymSet } from '@/modules/gym/types';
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

const repCount = (reps: number) => `${reps} ${reps === 1 ? 'rep' : 'reps'}`;

/** A set as a record row shows it: "82.5 kg × 5", or "11 reps" without weight. */
const setValue = (weightKg: number, reps: number, unit: WeightUnit) =>
  weightKg > 0 ? `${formatWeight(weightKg, unit)} × ${reps}` : repCount(reps);

export function recordValue(event: PrEvent, unit: WeightUnit): string {
  return setValue(event.weightKg, event.reps, unit);
}

/** What made this week's set a record. */
export function recordNote(event: PrEvent, unit: WeightUnit): string {
  if (event.kind === 'e1rm') return `est. 1RM +${formatWeight(event.value - event.previous, unit)}`;
  if (event.previous === null) return `first at ${repCount(event.reps)}`;
  if (event.unit === 'reps') return `+${repCount(event.value - event.previous)}`;
  return `+${formatWeight(event.value - event.previous, unit)}`;
}

export function bestValue(record: AllTimeRecord, unit: WeightUnit): string {
  return setValue(record.weightKg, record.reps, unit);
}

export function bestNote(record: AllTimeRecord, unit: WeightUnit): string | null {
  return record.e1rm === null ? null : `est. 1RM ${formatWeight(record.e1rm, unit)}`;
}

type LoggedSet = Pick<GymSet, 'exerciseId' | 'localDate' | 'weightKg' | 'reps' | 'isWarmup'>;

/** "Yesterday · 3 sets · 45 kg × 10": the last day an exercise was done, with its heaviest working set. */
export function lastSessionLine(sets: readonly LoggedSet[], exerciseId: string, today: string, unit: WeightUnit): string | undefined {
  const working = sets.filter((s) => s.exerciseId === exerciseId && !s.isWarmup);
  if (working.length === 0) return undefined;
  const last = working.reduce((max, s) => (s.localDate > max ? s.localDate : max), working[0].localDate);
  const done = working.filter((s) => s.localDate === last);
  const best = done.reduce((a, b) => (((b.weightKg ?? 0) - (a.weightKg ?? 0) || b.reps - a.reps) > 0 ? b : a));
  return `${dayLabel(last, today)} · ${done.length} ${done.length === 1 ? 'set' : 'sets'} · ${setValue(best.weightKg ?? 0, best.reps, unit)}`;
}
