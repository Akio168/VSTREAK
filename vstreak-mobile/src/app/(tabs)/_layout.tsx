import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useTimezoneSync } from '@/core/profile/useTimezoneSync';
import { registry } from '@/modules';
import { theme } from '@/ui/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export default function TabsLayout() {
  useTimezoneSync();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: { backgroundColor: theme.colors.background, borderTopColor: theme.colors.border },
        tabBarActiveTintColor: theme.colors.accent,
        tabBarInactiveTintColor: theme.colors.textMuted,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Dashboard', tabBarIcon: ({ color, size }) => <Ionicons name="grid-outline" color={String(color)} size={size} /> }}
      />
      {registry.tabs().map((m) => (
        <Tabs.Screen
          key={m.id}
          name={m.route}
          options={{
            title: m.title,
            tabBarIcon: ({ color, size }) => <Ionicons name={m.icon as IconName} color={String(color)} size={size} />,
          }}
        />
      ))}
      <Tabs.Screen
        name="settings"
        options={{ title: 'Settings', tabBarIcon: ({ color, size }) => <Ionicons name="settings-outline" color={String(color)} size={size} /> }}
      />
    </Tabs>
  );
}
