import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { WidgetBoundary } from '@/core/dashboard/WidgetBoundary';
import { localDateString, longDate, resolveTimeZone } from '@/core/dates';
import { BurnedTodayProvider } from '@/core/energy/burnedToday';
import { href } from '@/core/href';
import type { ModuleRegistry } from '@/core/modules/registry';
import { SyncIndicator } from '@/core/offline/SyncIndicator';
import { useProfile } from '@/core/profile/profile';
import { useNow } from '@/core/useNow';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Screen } from '@/ui/Screen';
import { ScreenHeader } from '@/ui/ScreenHeader';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

export function Dashboard({ registry }: { registry: ModuleRegistry }) {
  const styles = useStyles();
  const widgets = registry.widgets();
  const action = registry.action();
  const router = useRouter();
  const { data: profile } = useProfile();
  // Tabs stay mounted, so the date is read again each minute to roll over at midnight.
  const today = localDateString(useNow(60_000), resolveTimeZone(profile?.timezone));
  return (
    <Screen
      // Below the scrolling page, not over it: it would cover the muscle map.
      footer={
        action ? (
          <View style={styles.action}>
            <Button
              title={action.label}
              icon={action.icon}
              // Over the module's own first screen, so Back leads there.
              onPress={() => router.push(href(action.route), { withAnchor: true })}
            />
          </View>
        ) : undefined
      }
    >
      <ScreenHeader eyebrow={longDate(today)} title="Today" onProfile={() => router.push(href('/settings'))} />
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

const useStyles = createStyles(() => ({
  action: { paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm },
}));
