import { useMemo } from 'react';
import { localDateString, resolveTimeZone, weekRange } from '@/core/dates';
import { useProfile } from '@/core/profile/profile';
import { useExercises } from '@/modules/gym/hooks/useExercises';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { analyzeAll, weeklyPrs, type PrEvent } from '@/modules/gym/pr';

/** PRs set this week (Monday to Sunday, in the profile time zone), newest first. */
export function useWeeklyPrs(options?: { now?: () => Date }): { prs: PrEvent[]; ready: boolean } {
  const { data: history } = useGymHistory();
  const { data: exercises } = useExercises();
  const { data: profile } = useProfile();
  const timeZone = resolveTimeZone(profile?.timezone);
  const clock = options?.now ?? (() => new Date());

  return useMemo(() => {
    if (!history || !exercises) return { prs: [], ready: false };
    const today = localDateString(clock(), timeZone);
    const analyses = analyzeAll(exercises, history).values();
    return { prs: weeklyPrs(analyses, weekRange(today)), ready: true };
  }, [history, exercises, timeZone]);
}
