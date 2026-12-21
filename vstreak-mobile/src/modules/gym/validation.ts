import type { ExerciseKind } from '@/modules/gym/types';

const REPS_MESSAGE = 'Reps must be a whole number from 1 to 100.';

/** Returns an error message, or null when the set is valid. Weight is in kg. */
export function validateSetInput(kind: ExerciseKind, weightKg: number | null, reps: number | null): string | null {
  if (kind === 'weighted') {
    if (weightKg === null || weightKg <= 0) return 'Enter a weight above 0.';
    if (weightKg > 1000) return 'Weight can be at most 1000 kg.';
  } else if (weightKg !== null && (weightKg < 0 || weightKg > 500)) {
    return 'Added weight must be between 0 and 500 kg.';
  }
  if (reps === null || !Number.isInteger(reps) || reps < 1 || reps > 100) return REPS_MESSAGE;
  return null;
}
