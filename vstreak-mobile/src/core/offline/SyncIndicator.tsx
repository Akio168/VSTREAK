import { useSyncStatus } from '@/core/offline/syncStatus';
import { Text } from '@/ui/Text';

export function SyncIndicator() {
  const { pending, paused } = useSyncStatus();
  if (pending === 0) return null;
  const label = paused > 0 ? `${paused} change${paused === 1 ? '' : 's'} waiting for connection` : 'Syncing…';
  return (
    <Text variant="caption" tone="muted">
      {label}
    </Text>
  );
}
