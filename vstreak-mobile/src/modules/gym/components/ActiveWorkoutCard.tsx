import { useNow } from '@/modules/gym/hooks/useNow';
import { formatDuration } from '@/modules/gym/format';
import type { GymSession } from '@/modules/gym/types';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';

export function ActiveWorkoutCard({
  session,
  onLogSet,
  onFinish,
}: {
  session: GymSession;
  onLogSet: () => void;
  onFinish: () => void;
}) {
  const now = useNow(1000);
  return (
    <Card>
      <Text variant="label">Workout in progress</Text>
      <Text testID="workout-timer" variant="number">
        {formatDuration(now.getTime() - Date.parse(session.startedAt))}
      </Text>
      <Button title="Log a set" onPress={onLogSet} />
      <Button title="Finish workout" variant="ghost" onPress={onFinish} />
    </Card>
  );
}
