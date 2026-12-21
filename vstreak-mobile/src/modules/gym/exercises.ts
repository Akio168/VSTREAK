import type { Exercise, GymSet } from '@/modules/gym/types';

const EQUIPMENT_LABEL: Record<Exercise['equipment'], string> = {
  free_weight: 'free weight',
  machine: 'machine',
  cable: 'cable',
  bodyweight: 'bodyweight',
  other: 'other',
};

export function equipmentLabel(equipment: Exercise['equipment']): string {
  return EQUIPMENT_LABEL[equipment];
}

/** Case-insensitive match on the name or equipment label. An empty query returns everything. Sorted by name. */
export function filterExercises(exercises: readonly Exercise[], query: string): Exercise[] {
  const q = query.trim().toLowerCase();
  return exercises
    .filter((e) => q === '' || e.name.toLowerCase().includes(q) || EQUIPMENT_LABEL[e.equipment].includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Distinct exercise ids, most recently used first. */
export function recentExerciseIds(sets: readonly GymSet[], limit: number, excludeIds?: ReadonlySet<string>): string[] {
  const latest = new Map<string, number>();
  for (const s of sets) {
    if (excludeIds?.has(s.exerciseId)) continue;
    const t = Date.parse(s.performedAt);
    const current = latest.get(s.exerciseId);
    if (current === undefined || t > current) latest.set(s.exerciseId, t);
  }
  return [...latest.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([id]) => id);
}

export function lastSetFor(sets: readonly GymSet[], exerciseId: string): GymSet | null {
  let best: GymSet | null = null;
  for (const s of sets) {
    if (s.exerciseId === exerciseId && (best === null || Date.parse(s.performedAt) > Date.parse(best.performedAt))) best = s;
  }
  return best;
}
