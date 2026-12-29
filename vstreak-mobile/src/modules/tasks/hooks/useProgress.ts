import { useToday, type ClockOptions } from '@/core/useToday';
import { useXpTotalQuery } from '@/core/xp/useXpTotal';
import { getProgress } from '@/modules/tasks/api';
import { useTaskState } from '@/modules/tasks/hooks/useTaskState';

/** XP, level and streak. `data` stays undefined until both have loaded, so that zeros are never shown for them. */
export function useProgress(options?: ClockOptions) {
  const { today } = useToday(options);
  const state = useTaskState(options);
  const xp = useXpTotalQuery();
  return {
    data: today === null || !state.data || xp.data === undefined ? undefined : getProgress(state.data, { xp: xp.data, today }),
    isError: state.isError || xp.isError,
  };
}
