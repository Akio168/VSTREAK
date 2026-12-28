import { useMemo } from 'react';
import { useBodyMeasurements } from '@/core/body/useBodyMeasurements';
import { weekRange } from '@/core/dates';
import { useExercises } from '@/modules/gym/hooks/useExercises';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { useGymSessions } from '@/modules/gym/hooks/useGymSessions';
import { useRegionMap } from '@/modules/gym/hooks/useRegionMap';
import { useToday, type ClockOptions } from '@/modules/gym/hooks/useToday';
import { analyzeAll, weeklyPrs } from '@/modules/gym/pr';
import { dayCalories, weekDays, weekNumbers, type Calories, type WeekDay, type WeekNumbers } from '@/modules/gym/week';

/** The days of this week, or null until everything they are made of has loaded. */
export function useWeekSummary(options?: ClockOptions): { days: WeekDay[]; nameOf: (exerciseId: string) => string } | null {
  const { data: sessions } = useGymSessions();
  const { data: history } = useGymHistory();
  const { data: regions } = useRegionMap();
  const { data: exercises } = useExercises();
  const { today, nowMs } = useToday(options);

  const analyses = useMemo(
    () => (history && exercises ? [...analyzeAll(exercises, history).values()] : null),
    [exercises, history],
  );
  const prs = useMemo(() => (analyses && today ? weeklyPrs(analyses, weekRange(today)) : null), [analyses, today]);
  const nameOf = useMemo(() => {
    const names = new Map(exercises?.map((e) => [e.id, e.name]));
    return (exerciseId: string) => names.get(exerciseId) ?? 'Exercise';
  }, [exercises]);

  // Keyed on the time as well as the date: an open workout keeps getting longer.
  return useMemo(() => {
    if (!sessions || !history || !regions || !prs || !today) return null;
    return { days: weekDays({ sessions, sets: history, regions, prs, today, now: new Date(nowMs) }), nameOf };
  }, [sessions, history, regions, prs, today, nowMs, nameOf]);
}

/** This week's working sets and calories, or null until loaded. */
export function useWeekNumbers(options?: ClockOptions): WeekNumbers | null {
  const { data: sessions } = useGymSessions();
  const { data: history } = useGymHistory();
  const { data: measurements } = useBodyMeasurements();
  const { today, nowMs } = useToday(options);

  return useMemo(() => {
    if (!sessions || !history || !measurements || !today) return null;
    return weekNumbers(sessions, history, measurements, today, new Date(nowMs));
  }, [sessions, history, measurements, today, nowMs]);
}

/** Today's calories burned, or null until loaded. */
export function useTodayCalories(options?: ClockOptions): Calories | null {
  const { data: sessions } = useGymSessions();
  const { data: history } = useGymHistory();
  const { data: measurements } = useBodyMeasurements();
  const { today, nowMs } = useToday(options);

  return useMemo(() => {
    if (!sessions || !history || !measurements || !today) return null;
    return dayCalories(sessions, history, measurements, today, new Date(nowMs));
  }, [sessions, history, measurements, today, nowMs]);
}
