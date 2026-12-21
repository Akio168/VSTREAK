import type { ModuleRegistry } from '@/core/modules/registry';
import { WidgetBoundary } from '@/core/dashboard/WidgetBoundary';
import { SyncIndicator } from '@/core/offline/SyncIndicator';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';

export function Dashboard({ registry }: { registry: ModuleRegistry }) {
  const widgets = registry.widgets();
  return (
    <Screen>
      <Text variant="title">Dashboard</Text>
      <SyncIndicator />
      {widgets.length === 0 ? (
        <Card>
          <Text variant="label">No trackers yet</Text>
          <Text variant="caption" tone="muted">
            Your trackers will show up here as they are added.
          </Text>
        </Card>
      ) : (
        widgets.map(({ id, title, DashboardWidget }) => (
          <WidgetBoundary key={id} title={title}>
            {DashboardWidget ? <DashboardWidget /> : null}
          </WidgetBoundary>
        ))
      )}
    </Screen>
  );
}
