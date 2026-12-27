import { useMemo } from 'react';
import { weekRange } from '@/core/dates';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { useRegionMap } from '@/modules/gym/hooks/useRegionMap';
import { useToday, type ClockOptions } from '@/modules/gym/hooks/useToday';
import { levelsOf, muscleIntensity, type MuscleIntensity } from '@/modules/gym/muscles';
import type { MuscleLevels } from '@/ui/bodyGroups';

/** This week's training intensity per muscle group, or null until loaded. */
export function useMuscleWeek(
  options?: ClockOptions,
): { list: MuscleIntensity[]; levels: MuscleLevels; trained: boolean } | null {
  const { data: history } = useGymHistory();
  const { data: regions } = useRegionMap();
  const { today } = useToday(options);

  return useMemo(() => {
    if (!history || !regions || !today) return null;
    const week = weekRange(today);
    const list = muscleIntensity(history, regions, week);
    // Judged by the sets, not the list: an exercise without regions still counts as training.
    const trained = history.some((s) => !s.isWarmup && s.localDate >= week.start && s.localDate <= week.end);
    return { list, levels: levelsOf(list), trained };
  }, [history, regions, today]);
}
