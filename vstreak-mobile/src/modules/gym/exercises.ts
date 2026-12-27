import type { Equipment, Exercise, GymSet } from '@/modules/gym/types';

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

export type EquipmentFilter = 'all' | Equipment;

const FILTERS: readonly { value: EquipmentFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'free_weight', label: 'Free weights' },
  { value: 'machine', label: 'Machines' },
  { value: 'cable', label: 'Cables' },
  { value: 'bodyweight', label: 'Bodyweight' },
  { value: 'other', label: 'Other' },
];

/** The filter chips. "Other" is offered only while a non-archived exercise has that equipment. */
export function equipmentFilters(exercises: readonly Exercise[]): { value: EquipmentFilter; label: string }[] {
  const hasOther = exercises.some((e) => !e.archived && e.equipment === 'other');
  return FILTERS.filter((f) => f.value !== 'other' || hasOther);
}

/**
 * Case-insensitive match on the name or equipment label, within the chosen equipment. An empty query with 'all'
 * returns everything. Sorted by name.
 */
export function filterExercises(
  exercises: readonly Exercise[],
  query: string,
  equipment: EquipmentFilter = 'all',
): Exercise[] {
  const q = query.trim().toLowerCase();
  return exercises
    .filter((e) => equipment === 'all' || e.equipment === equipment)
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
