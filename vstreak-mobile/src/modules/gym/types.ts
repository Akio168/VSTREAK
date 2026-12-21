export type Equipment = 'free_weight' | 'machine' | 'cable' | 'bodyweight' | 'other';
export type ExerciseKind = 'weighted' | 'bodyweight';
export type SessionMode = 'auto' | 'manual';
export type CaloriesSource = 'estimate' | 'manual' | 'health';

export type Exercise = {
  id: string;
  userId: string | null;
  slug: string | null;
  name: string;
  equipment: Equipment;
  kind: ExerciseKind;
  archived?: boolean;
};

export type GymSession = {
  id: string;
  localDate: string;
  startedAt: string;
  endedAt: string | null;
  mode: SessionMode;
  caloriesKcal: number | null;
  caloriesSource: CaloriesSource | null;
};

export type GymSet = {
  id: string;
  sessionId: string;
  exerciseId: string;
  weightKg: number | null;
  reps: number;
  isWarmup: boolean;
  performedAt: string;
  localDate: string;
  createdAt: string;
};
