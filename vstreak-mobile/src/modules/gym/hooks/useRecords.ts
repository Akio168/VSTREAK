import { useMemo } from 'react';
import { weekRange } from '@/core/dates';
import { exerciseSeries } from '@/modules/gym/charts';
import { useExercises } from '@/modules/gym/hooks/useExercises';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { useToday, type ClockOptions } from '@/modules/gym/hooks/useToday';
import { analyzeAll, weeklyPrs, type PrEvent } from '@/modules/gym/pr';
import { allTimeRecords, weekRecords, type AllTimeRecord } from '@/modules/gym/records';
import type { ExerciseKind } from '@/modules/gym/types';
import type { ChartPoint } from '@/ui/charts/points';

export type Records = {
  week: PrEvent[];
  allTime: AllTimeRecord[];
  nameOf: (exerciseId: string) => string;
  seriesOf: (exerciseId: string) => { kind: ExerciseKind; points: ChartPoint[] };
};

/** This week's and the all-time records, or null until loaded. */
export function useRecords(options?: ClockOptions): Records | null {
  const { data: history } = useGymHistory();
  const { data: exercises } = useExercises();
  const { today } = useToday(options);

  const analyses = useMemo(
    () => (history && exercises ? [...analyzeAll(exercises, history).values()] : null),
    [exercises, history],
  );
  const week = useMemo(
    () => (analyses && today ? weekRecords(weeklyPrs(analyses, weekRange(today))) : null),
    [analyses, today],
  );
  const allTime = useMemo(
    () => (history && exercises ? allTimeRecords(exercises, history) : null),
    [exercises, history],
  );

  return useMemo(() => {
    if (!history || !exercises || !week || !allTime) return null;
    const byId = new Map(exercises.map((e) => [e.id, e]));
    return {
      week,
      allTime,
      nameOf: (exerciseId) => byId.get(exerciseId)?.name ?? 'Exercise',
      seriesOf: (exerciseId) => {
        const sets = history.filter((s) => s.exerciseId === exerciseId);
        // An unknown exercise is judged by its sets, as the PR analysis does.
        const kind: ExerciseKind =
          byId.get(exerciseId)?.kind ?? (sets.some((s) => (s.weightKg ?? 0) > 0) ? 'weighted' : 'bodyweight');
        return { kind, points: exerciseSeries(kind, sets) };
      },
    };
  }, [history, exercises, week, allTime]);
}
