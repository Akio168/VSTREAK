import { Tabs, useSegments } from 'expo-router';
import { Platform } from 'react-native';
import { MealExpenseProvider } from '@/core/money/mealExpense';
import { useTimezoneSync } from '@/core/profile/useTimezoneSync';
import { registry } from '@/modules';
import { Icon, icons } from '@/ui/Icon';
import { useTheme } from '@/ui/theme';

const ICON_SIZE = 26;

export default function TabsLayout() {
  useTimezoneSync();
  const { colors } = useTheme();
  // A module's `add` screen is a task of its own, from photo to saved, so it has the whole screen. So do the
  // forms of a budget and of an entry.
  const segments: readonly string[] = useSegments();
  const task = ['add', 'budget'].includes(segments.at(-1) ?? '') || segments.includes('entry');
  // The provider is around every tab: the food screens ask it for the price of a meal.
  return (
    <MealExpenseProvider source={registry.mealExpense()}>
      <Tabs
        screenOptions={{
          headerShown: false,
          // Android lifts the bar above the keyboard, where it covers what is being typed about.
          tabBarHideOnKeyboard: Platform.OS === 'android',
          tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.separator, display: task ? 'none' : 'flex' },
          tabBarActiveTintColor: colors.tint,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{ title: 'Today', tabBarIcon: ({ color }) => <Icon icon={icons.today} color={color} size={ICON_SIZE} /> }}
        />
        {registry.tabs().map((m) => (
          <Tabs.Screen
            key={m.id}
            name={m.route}
            options={{
              title: m.title,
              tabBarIcon: ({ color }) => <Icon icon={{ ion: m.icon, symbol: m.symbol }} color={color} size={ICON_SIZE} />,
            }}
          />
        ))}
      </Tabs>
    </MealExpenseProvider>
  );
}
