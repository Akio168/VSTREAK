import { bodyweightOn } from '@/core/body/bodyweight';
import type { BodyMeasurement } from '@/core/body/types';
import { addDays, weekRange } from '@/core/dates';
import { isEmptyRemnant, sessionCalories, sessionDurationMs } from '@/modules/gym/calories';
import { muscleIntensity } from '@/modules/gym/muscles';
import type { PrEvent } from '@/modules/gym/pr';
import type { RegionMap } from '@/modules/gym/regionMap';
import type { GymSession, GymSet } from '@/modules/gym/types';
import type { MuscleGroup } from '@/ui/bodyGroups';

export type WeekDay = {
  localDate: string;
  isToday: boolean;
  isFuture: boolean;
  workingSets: number;
  durationMs: number;
  /** The one or two groups with the most sets that day. */
  topGroups: MuscleGroup[];
  /** Exercises with a record that day. */
  recordExerciseIds: string[];
};

export type WeekInput = {
  sessions: readonly GymSession[];
  sets: readonly GymSet[];
  regions: RegionMap;
  prs: readonly PrEvent[];
  today: string;
  now: Date;
};

/** Monday to Sunday of the week that holds `today`, always seven days. */
export function weekDays({ sessions, sets, regions, prs, today, now }: WeekInput): WeekDay[] {
  const { start } = weekRange(today);
  return Array.from({ length: 7 }, (_, i) => {
    const localDate = addDays(start, i);
    const daySets = sets.filter((s) => s.localDate === localDate);
    const trained = new Set(daySets.map((s) => s.sessionId));
    return {
      localDate,
      isToday: localDate === today,
      isFuture: localDate > today,
      workingSets: daySets.filter((s) => !s.isWarmup).length,
      // The whole history is passed on, so a session keeps its full length.
      durationMs: sessions
        .filter((session) => trained.has(session.id))
        .reduce((total, session) => total + sessionDurationMs(session, sets, now), 0),
      topGroups: muscleIntensity(daySets, regions, { start: localDate, end: localDate })
        .filter((m) => m.sets > 0)
        .slice(0, 2)
        .map((m) => m.group),
      recordExerciseIds: [...new Set(prs.filter((p) => p.localDate === localDate).map((p) => p.exerciseId))],
    };
  });
}

export type WeekNumbers = { workingSets: number; kcal: number; missing: 'none' | 'some' | 'all' };

/** This week's working sets and calories. `missing` says how many workouts lack a bodyweight for an estimate. */
export function weekNumbers(
  sessions: readonly GymSession[],
  sets: readonly GymSet[],
  measurements: readonly BodyMeasurement[],
  today: string,
  now: Date,
): WeekNumbers {
  const { start, end } = weekRange(today);
  const inWeek = (localDate: string) => localDate >= start && localDate <= end;

  return {
    workingSets: sets.filter((s) => !s.isWarmup && inWeek(s.localDate)).length,
    ...caloriesOf(sessions, sets, measurements, inWeek, now),
  };
}

export type Calories = Pick<WeekNumbers, 'kcal' | 'missing'>;

/** Calories of one day. `missing` says how many of its workouts lack a bodyweight for an estimate. */
export function dayCalories(
  sessions: readonly GymSession[],
  sets: readonly GymSet[],
  measurements: readonly BodyMeasurement[],
  localDate: string,
  now: Date,
): Calories {
  return caloriesOf(sessions, sets, measurements, (date) => date === localDate, now);
}

function caloriesOf(
  sessions: readonly GymSession[],
  sets: readonly GymSet[],
  measurements: readonly BodyMeasurement[],
  includes: (localDate: string) => boolean,
  now: Date,
): Calories {
  let kcal = 0;
  let workouts = 0;
  let unknown = 0;
  for (const session of sessions) {
    if (!includes(session.localDate)) continue;
    const own = sets.filter((s) => s.sessionId === session.id);
    if (isEmptyRemnant(session, own)) continue;
    workouts += 1;
    const calories = sessionCalories(session, own, bodyweightOn(measurements, session.localDate), now);
    if (calories.needsBodyweight) unknown += 1;
    else kcal += calories.kcal ?? 0;
  }
  return { kcal, missing: unknown === 0 ? 'none' : unknown === workouts ? 'all' : 'some' };
}
