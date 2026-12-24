import { bodyweightOn } from '@/core/body/bodyweight';
import type { BodyMeasurement } from '@/core/body/types';
import { addDays, weekRange } from '@/core/dates';
import { sessionCalories } from '@/modules/gym/calories';
import { e1rmEligible, estimatedOneRepMax } from '@/modules/gym/pr';
import type { ExerciseKind, GymSession, GymSet } from '@/modules/gym/types';
import { volumeKg } from '@/modules/gym/workout';
import type { ChartPoint } from '@/ui/charts/points';

export const DAY_POINT_LIMIT = 24;
export const WEEK_COUNT = 12;

const point = (localDate: string, value: number): ChartPoint => ({
  x: Date.parse(`${localDate}T00:00:00Z`),
  value,
  label: localDate,
});

/** Best estimated 1RM (weighted) or best unweighted reps (bodyweight) per training day, for one exercise. */
export function exerciseSeries(kind: ExerciseKind, sets: readonly GymSet[]): ChartPoint[] {
  const best = new Map<string, number>();
  for (const s of sets) {
    if (s.isWarmup) continue;
    let value: number;
    if (kind === 'weighted') {
      if (!e1rmEligible(kind, s)) continue;
      value = estimatedOneRepMax(s.weightKg as number, s.reps);
    } else {
      if ((s.weightKg ?? 0) !== 0) continue;
      value = s.reps;
    }
    best.set(s.localDate, Math.max(value, best.get(s.localDate) ?? value));
  }
  return [...best.keys()]
    .sort()
    .slice(-DAY_POINT_LIMIT)
    .map((date) => point(date, best.get(date) as number));
}

/** The Mondays of the last `WEEK_COUNT` weeks, oldest first, ending with the current week. */
function weekStarts(today: string): string[] {
  const current = weekRange(today).start;
  return Array.from({ length: WEEK_COUNT }, (_, i) => addDays(current, (i - WEEK_COUNT + 1) * 7));
}

export function weeklyVolume(sets: readonly GymSet[], today: string): ChartPoint[] {
  return weekStarts(today).map((start) => {
    const end = addDays(start, 6);
    return point(start, volumeKg(sets.filter((s) => s.localDate >= start && s.localDate <= end)));
  });
}

export function weeklyCalories(
  sessions: readonly GymSession[],
  sets: readonly GymSet[],
  measurements: readonly BodyMeasurement[],
  today: string,
  now: Date,
): { points: ChartPoint[]; missingBodyweight: boolean } {
  const bySession = new Map<string, GymSet[]>();
  for (const s of sets) {
    const list = bySession.get(s.sessionId);
    if (list) list.push(s);
    else bySession.set(s.sessionId, [s]);
  }

  let missingBodyweight = false;
  const points = weekStarts(today).map((start) => {
    const end = addDays(start, 6);
    let total = 0;
    for (const session of sessions) {
      if (session.localDate < start || session.localDate > end) continue;
      const own = bySession.get(session.id) ?? [];
      // An auto session whose sets were all deleted is an empty remnant.
      if (session.mode === 'auto' && own.length === 0 && session.caloriesSource === null) continue;
      const calories = sessionCalories(session, own, bodyweightOn(measurements, session.localDate), now);
      if (calories.needsBodyweight) missingBodyweight = true;
      else total += calories.kcal ?? 0;
    }
    return point(start, total);
  });
  return { points, missingBodyweight };
}
