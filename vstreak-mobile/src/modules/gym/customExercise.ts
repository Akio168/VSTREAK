import type { Region } from '@/modules/gym/regions';
import type { Exercise } from '@/modules/gym/types';

export type RegionLevel = 'main' | 'light' | 'medium' | 'strong';
export type RegionSelection = Partial<Record<Region, RegionLevel>>;

export const HELPER_WEIGHTS = { light: 0.3, medium: 0.5, strong: 0.7 } as const;

const NEXT_LEVEL: Record<RegionLevel, RegionLevel | undefined> = {
  main: 'light',
  light: 'medium',
  medium: 'strong',
  strong: undefined,
};

export function regionLabel(region: Region): string {
  const text = region.replace(/_/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function regionWeight(level: RegionLevel): number {
  return level === 'main' ? 1 : HELPER_WEIGHTS[level];
}

/** Tap order: none, main, light, medium, strong, none. A new main demotes the previous main to strong. */
export function cycleRegionLevel(selection: RegionSelection, region: Region): RegionSelection {
  const current = selection[region];
  const next = current === undefined ? 'main' : NEXT_LEVEL[current];
  const result: RegionSelection = { ...selection };
  if (next === undefined) {
    delete result[region];
    return result;
  }
  if (next === 'main') {
    for (const [other, level] of Object.entries(result) as [Region, RegionLevel][]) {
      if (level === 'main') result[other] = 'strong';
    }
  }
  result[region] = next;
  return result;
}

/** Maps stored weights back to levels: 1 is main, otherwise the nearest helper level. */
export function selectionFromRegions(rows: readonly { region: Region; weight: number }[]): RegionSelection {
  const selection: RegionSelection = {};
  for (const { region, weight } of rows) {
    if (weight >= 0.999) {
      selection[region] = 'main';
      continue;
    }
    const levels = Object.entries(HELPER_WEIGHTS) as ['light' | 'medium' | 'strong', number][];
    const nearest = levels.reduce((best, cur) => (Math.abs(cur[1] - weight) < Math.abs(best[1] - weight) ? cur : best));
    selection[region] = nearest[0];
  }
  return selection;
}

export function validateExerciseForm(input: {
  name: string;
  selection: RegionSelection;
  existingNames: readonly string[];
  editingName?: string;
}): string | null {
  const name = input.name.trim();
  if (name === '') return 'Enter a name.';
  if (name.length > 80) return 'Name can be at most 80 characters.';
  const lower = name.toLowerCase();
  const editing = input.editingName?.trim().toLowerCase();
  if (input.existingNames.some((n) => n.trim().toLowerCase() === lower && n.trim().toLowerCase() !== editing)) {
    return 'An exercise with this name already exists.';
  }
  const mains = Object.values(input.selection).filter((level) => level === 'main').length;
  if (mains !== 1) return 'Choose one main muscle region.';
  return null;
}

export type ExerciseDraft = Pick<Exercise, 'id' | 'name' | 'equipment' | 'kind'>;

/** The owner is explicit and every NOT NULL column is present; custom exercises have no slug. */
export const exerciseToRow = (e: ExerciseDraft, userId: string) => ({
  id: e.id,
  user_id: userId,
  name: e.name,
  equipment: e.equipment,
  kind: e.kind,
});

export const exerciseToArchiveRow = (e: ExerciseDraft, userId: string, deletedAt: string) => ({
  ...exerciseToRow(e, userId),
  deleted_at: deletedAt,
});

export type RegionWriteRow = { exercise_id: string; region: Region; weight: number; deleted_at: string | null };

/** Region rows carry no user_id (ownership comes through the exercise). Removed regions keep their weight, since weight is NOT NULL. */
export function regionRows(
  exerciseId: string,
  selection: RegionSelection,
  existing: readonly { region: Region; weight: number }[],
  deletedAt: string,
): RegionWriteRow[] {
  const rows: RegionWriteRow[] = (Object.entries(selection) as [Region, RegionLevel][]).map(([region, level]) => ({
    exercise_id: exerciseId,
    region,
    weight: regionWeight(level),
    deleted_at: null,
  }));
  for (const old of existing) {
    if (selection[old.region] === undefined) {
      rows.push({ exercise_id: exerciseId, region: old.region, weight: old.weight, deleted_at: deletedAt });
    }
  }
  return rows;
}
