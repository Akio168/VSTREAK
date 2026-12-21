/** The fixed list of muscle regions. Must match the check constraint in the gym schema migration. */
export const REGIONS = [
  'chest',
  'front_delts',
  'side_delts',
  'rear_delts',
  'biceps',
  'triceps',
  'forearms',
  'upper_back',
  'lats',
  'lower_back',
  'abs',
  'obliques',
  'glutes',
  'quads',
  'hamstrings',
  'calves',
] as const;

export type Region = (typeof REGIONS)[number];
