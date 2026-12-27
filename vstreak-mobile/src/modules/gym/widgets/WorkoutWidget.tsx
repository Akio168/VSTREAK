import { ActiveWorkoutCard } from '@/modules/gym/components/ActiveWorkoutCard';
import { useWorkoutControls } from '@/modules/gym/hooks/useWorkoutControls';
import { LoadingCard } from '@/modules/gym/widgets/LoadingCard';
import { Button } from '@/ui/Button';

/** Start a workout, or follow the one in progress. */
export function WorkoutWidget() {
  const { active, start, logSet, finish } = useWorkoutControls({ fromOtherTab: true });
  if (active === undefined) return <LoadingCard />;
  if (active === null) return <Button title="Start workout" onPress={start} />;
  return <ActiveWorkoutCard session={active} onLogSet={logSet} onFinish={finish} />;
}
