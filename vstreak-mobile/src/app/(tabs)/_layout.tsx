import { Ionicons } from '@expo/vector-icons';
import { Tabs, useSegments } from 'expo-router';
import { Platform } from 'react-native';
import { useTimezoneSync } from '@/core/profile/useTimezoneSync';
import { registry } from '@/modules';
import { useTheme } from '@/ui/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

export default function TabsLayout() {
  useTimezoneSync();
  const { colors } = useTheme();
  // A module's `add` screen is a task of its own, from photo to saved, so it has the whole screen.
  const segments: readonly string[] = useSegments();
  const adding = segments.at(-1) === 'add';
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // Android lifts the bar above the keyboard, where it covers what is being typed about.
        tabBarHideOnKeyboard: Platform.OS === 'android',
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.separator, display: adding ? 'none' : 'flex' },
        tabBarActiveTintColor: colors.tint,
        tabBarInactiveTintColor: colors.textMuted,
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
