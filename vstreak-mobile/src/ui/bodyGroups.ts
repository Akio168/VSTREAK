export const MUSCLE_GROUPS = [
  'chest', 'shoulders', 'upper_back', 'lats', 'lower_back', 'biceps', 'triceps',
  'forearms', 'abs', 'obliques', 'glutes', 'quads', 'hamstrings', 'calves',
] as const;

export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const muscleGroupLabel = (group: MuscleGroup): string => {
  const text = group.replace('_', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** 0 = not trained, 4 = hardest. */
export type HeatLevel = 0 | 1 | 2 | 3 | 4;
export type MuscleLevels = Readonly<Record<MuscleGroup, HeatLevel>>;
