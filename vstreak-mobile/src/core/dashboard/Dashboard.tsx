import { useRouter } from 'expo-router';
import { WidgetBoundary } from '@/core/dashboard/WidgetBoundary';
import { localDateString, longDate, resolveTimeZone } from '@/core/dates';
import { BurnedTodayProvider } from '@/core/energy/burnedToday';
import { href } from '@/core/href';
import type { ModuleRegistry } from '@/core/modules/registry';
import { SyncIndicator } from '@/core/offline/SyncIndicator';
import { useProfile } from '@/core/profile/profile';
import { useNow } from '@/core/useNow';
import { Card } from '@/ui/Card';
import { FloatingButton } from '@/ui/FloatingButton';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { Text } from '@/ui/Text';

export function Dashboard({ registry }: { registry: ModuleRegistry }) {
  const widgets = registry.widgets();
  const action = registry.action();
  const router = useRouter();
  const { data: profile } = useProfile();
  // Tabs stay mounted, so the date is read again each minute to roll over at midnight.
  const today = localDateString(useNow(60_000), resolveTimeZone(profile?.timezone));
  return (
    <Screen
      home
      floating={
        action ? (
          <FloatingButton
            title={action.label}
            icon={action.icon}
            // Over the module's own first screen, so Back leads there.
            onPress={() => router.push(href(action.route), { withAnchor: true })}
          />
        ) : undefined
      }
    >
      <ScreenHeader eyebrow={longDate(today)} title="Today" onProfile={() => router.push(href('/settings'))} onAssistant={() => router.push(href('/assistant'))} />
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
