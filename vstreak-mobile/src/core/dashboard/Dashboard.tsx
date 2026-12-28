import { WidgetBoundary } from '@/core/dashboard/WidgetBoundary';
import { localDateString, longDate, resolveTimeZone } from '@/core/dates';
import { BurnedTodayProvider } from '@/core/energy/burnedToday';
import type { ModuleRegistry } from '@/core/modules/registry';
import { SyncIndicator } from '@/core/offline/SyncIndicator';
import { useProfile } from '@/core/profile/profile';
import { useNow } from '@/core/useNow';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export function Dashboard({ registry }: { registry: ModuleRegistry }) {
  const widgets = registry.widgets();
  const { data: profile } = useProfile();
  // Tabs stay mounted, so the date is read again each minute to roll over at midnight.
  const today = localDateString(useNow(60_000), resolveTimeZone(profile?.timezone));
  return (
    <Screen>
      <Text variant="footnote" tone="muted">
        {longDate(today).toUpperCase()}
      </Text>
      <Text variant="largeTitle">Summary</Text>
      <SyncIndicator />
      {widgets.length === 0 ? (
        <Card>
          <Text variant="label">No trackers yet</Text>
          <Text variant="caption" tone="muted">
            Your trackers will show up here as they are added.
          </Text>
        </Card>
      ) : (
        <BurnedTodayProvider source={registry.burnedToday()}>
          {widgets.map(({ id, title, Component }) => (
            <WidgetBoundary key={id} title={title}>
              <Component />
            </WidgetBoundary>
          ))}
        </BurnedTodayProvider>
      )}
    </Screen>
  );
}
