import type { CaloriesSource, Exercise, GymSession, GymSet, SessionMode } from '@/modules/gym/types';

export type ExerciseRow = {
  id: string;
  user_id: string | null;
  slug: string | null;
  name: string;
  equipment: Exercise['equipment'];
  kind: Exercise['kind'];
  deleted_at?: string | null;
};

export type SetRow = {
  id: string;
  session_id: string;
  exercise_id: string;
  weight_kg: number | string | null;
  reps: number;
  is_warmup: boolean;
  performed_at: string;
  local_date: string;
  created_at: string;
};

export type SessionRow = {
  id: string;
  local_date: string;
  started_at: string;
  ended_at: string | null;
  mode: SessionMode;
  calories_kcal: number | string | null;
  calories_source: CaloriesSource | null;
};

export const rowToExercise = (r: ExerciseRow): Exercise => ({
  id: r.id,
  userId: r.user_id,
  slug: r.slug,
  name: r.name,
  equipment: r.equipment,
  kind: r.kind,
  archived: r.deleted_at != null,
});

export const rowToSet = (r: SetRow): GymSet => ({
  id: r.id,
  sessionId: r.session_id,
  exerciseId: r.exercise_id,
  weightKg: r.weight_kg === null ? null : Number(r.weight_kg),
  reps: r.reps,
  isWarmup: r.is_warmup,
  performedAt: r.performed_at,
  localDate: r.local_date,
  createdAt: r.created_at,
});

export const rowToSession = (r: SessionRow): GymSession => ({
  id: r.id,
  localDate: r.local_date,
  startedAt: r.started_at,
  endedAt: r.ended_at,
  mode: r.mode,
  caloriesKcal: r.calories_kcal === null ? null : Number(r.calories_kcal),
  caloriesSource: r.calories_source,
});

/** Every NOT NULL column is included, because Postgres checks them on the proposed row even for an update. */
export const setToRow = (s: GymSet, userId: string) => ({
  id: s.id,
  user_id: userId,
  session_id: s.sessionId,
  exercise_id: s.exerciseId,
  weight_kg: s.weightKg,
  reps: s.reps,
  is_warmup: s.isWarmup,
  performed_at: s.performedAt,
  local_date: s.localDate,
  created_at: s.createdAt,
});

export const setToDeleteRow = (s: GymSet, userId: string, deletedAt: string) => ({
  ...setToRow(s, userId),
  deleted_at: deletedAt,
});

/** The calorie columns are left out on purpose: an upsert only updates the columns it sends. */
export const sessionToRow = (s: GymSession, userId: string) => ({
  id: s.id,
  user_id: userId,
  local_date: s.localDate,
  started_at: s.startedAt,
  ended_at: s.endedAt,
  mode: s.mode,
});

export const sessionToDeleteRow = (s: GymSession, userId: string, deletedAt: string) => ({
  ...sessionToRow(s, userId),
  deleted_at: deletedAt,
});

/** The session row plus both calorie columns (set together or cleared together). */
export const sessionWithCaloriesToRow = (s: GymSession, userId: string) => ({
  ...sessionToRow(s, userId),
  calories_kcal: s.caloriesKcal,
  calories_source: s.caloriesSource,
});
