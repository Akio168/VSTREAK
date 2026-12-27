import type { RegionMap } from '@/modules/gym/regionMap';
import type { Region } from '@/modules/gym/regions';
import type { GymSet } from '@/modules/gym/types';
import { MUSCLE_GROUPS, type HeatLevel, type MuscleGroup, type MuscleLevels } from '@/ui/bodyGroups';

const GROUP_OF: Record<Region, MuscleGroup> = {
  chest: 'chest',
  front_delts: 'shoulders',
  side_delts: 'shoulders',
  rear_delts: 'shoulders',
  biceps: 'biceps',
  triceps: 'triceps',
  forearms: 'forearms',
  upper_back: 'upper_back',
  lats: 'lats',
  lower_back: 'lower_back',
  abs: 'abs',
  obliques: 'obliques',
  glutes: 'glutes',
  quads: 'quads',
  hamstrings: 'hamstrings',
  calves: 'calves',
};

export function heatLevel(sets: number): HeatLevel {
  if (sets <= 0) return 0;
  if (sets < 5) return 1;
  if (sets < 9) return 2;
  if (sets < 13) return 3;
  return 4;
}

export type MuscleIntensity = { group: MuscleGroup; sets: number; level: HeatLevel };

/** Weighted working sets per muscle group in the date range (inclusive), hardest first. Every group is listed. */
export function muscleIntensity(
  sets: readonly GymSet[],
  regions: RegionMap,
  range: { start: string; end: string },
): MuscleIntensity[] {
  const totals = new Map<MuscleGroup, number>();
  for (const s of sets) {
    if (s.isWarmup || s.localDate < range.start || s.localDate > range.end) continue;
    // One set counts once per group, at the weight of the group's most involved region.
    const share = new Map<MuscleGroup, number>();
    for (const { region, weight } of regions[s.exerciseId] ?? []) {
      const group = GROUP_OF[region];
      share.set(group, Math.max(weight, share.get(group) ?? 0));
    }
    for (const [group, weight] of share) totals.set(group, (totals.get(group) ?? 0) + weight);
  }
  return MUSCLE_GROUPS.map((group) => {
    const total = Math.round((totals.get(group) ?? 0) * 10) / 10;
    return { group, sets: total, level: heatLevel(total) };
  }).sort((a, b) => b.sets - a.sets);
}

export const levelsOf = (list: readonly MuscleIntensity[]): MuscleLevels =>
  Object.fromEntries(list.map((m) => [m.group, m.level])) as Record<MuscleGroup, HeatLevel>;
