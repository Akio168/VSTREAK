import { resolveTimeZone } from '@/core/dates';
import { useProfile } from '@/core/profile/profile';
import type { WorkoutTodaySource } from '@/core/training/workoutToday';
import { useToday } from '@/core/useToday';
import { useGymHistory } from '@/modules/gym/hooks/useGymHistory';
import { useGymSessions } from '@/modules/gym/hooks/useGymSessions';
import { finishedWorkoutOn } from '@/modules/gym/workout';

/** Whether a workout was finished today, for other modules. */
export const GymWorkoutToday: WorkoutTodaySource = ({ children }) => {
  const { data: sessions } = useGymSessions();
  const { data: sets } = useGymHistory();
  const { data: profile } = useProfile();
  const { today } = useToday();
  const finished =
    sessions && sets && today ? finishedWorkoutOn(sessions, sets, today, resolveTimeZone(profile?.timezone)) : undefined;
  return <>{children(finished)}</>;
};
