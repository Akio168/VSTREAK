import { useNow } from '@/modules/gym/hooks/useNow';
import { formatDuration } from '@/modules/gym/format';
import type { GymSession } from '@/modules/gym/types';
import { Text } from '@/ui/Text';

export function WorkoutBanner({ session }: { session: GymSession }) {
  const now = useNow(1000);
  return (
    <Text variant="caption" tone="accent">
      {`Workout in progress · ${formatDuration(now.getTime() - Date.parse(session.startedAt))}`}
    </Text>
  );
}
