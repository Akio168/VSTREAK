import type { BurnedTodaySource } from '@/core/energy/burnedToday';
import { useTodayCalories } from '@/modules/gym/hooks/useWeekSummary';

/** Calories burned in today's workouts, for other modules' widgets. */
export const GymBurnedToday: BurnedTodaySource = ({ children }) => {
  const burned = useTodayCalories();
  return <>{children(burned)}</>;
};
