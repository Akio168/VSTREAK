import { regionLabel } from '@/modules/gym/customExercise';
import type { Region } from '@/modules/gym/regions';

export type RegionShare = { region: Region; weight: number };

/** Exercise id to its regions, most involved first. A plain object, because the persisted cache is JSON. */
export type RegionMap = Record<string, RegionShare[]>;

export type RegionMapRow = { exercise_id: string; region: Region; weight: number | string };

const byWeight = (a: RegionShare, b: RegionShare) => b.weight - a.weight;

export function toRegionMap(rows: readonly RegionMapRow[]): RegionMap {
  const map: RegionMap = {};
  for (const r of rows) (map[r.exercise_id] ??= []).push({ region: r.region, weight: Number(r.weight) });
  for (const list of Object.values(map)) list.sort(byWeight);
  return map;
}

export const withRegions = (map: RegionMap, exerciseId: string, regions: readonly RegionShare[]): RegionMap => ({
  ...map,
  [exerciseId]: [...regions].sort(byWeight),
});

export const muscleTags = (map: RegionMap | undefined, exerciseId: string): string[] =>
  (map?.[exerciseId] ?? []).map((r) => regionLabel(r.region));
