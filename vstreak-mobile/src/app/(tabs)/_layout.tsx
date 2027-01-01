import { Tabs, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { href } from '@/core/href';
import { MealExpenseProvider } from '@/core/money/mealExpense';
import { useTimezoneSync } from '@/core/profile/useTimezoneSync';
import { reminders } from '@/core/reminders/reminders';
import { WorkoutTodayProvider } from '@/core/training/workoutToday';
import { registry } from '@/modules';
import { Icon, icons } from '@/ui/Icon';
import { fonts, useTheme } from '@/ui/theme';

const ICON_SIZE = 26;

export default function TabsLayout() {
  useTimezoneSync();
  const router = useRouter();
  // Here, because this is only there while someone is signed in. Going back to the tabs keeps them from being
  // opened a second time above a screen such as Settings.
  useEffect(() => reminders.onTap((path) => router.dismissTo(href(path))), [router]);
  const { colors } = useTheme();
  // A module's `add` screen is a task of its own, from photo to saved, so it has the whole screen. So do the
  // forms of a budget, of an entry and of a task.
  const segments: readonly string[] = useSegments();
  const form = ['add', 'budget'].includes(segments.at(-1) ?? '') || ['entry', 'task'].some((s) => segments.includes(s));
  // The providers are around every tab: the food screens ask for the price of a meal, the tasks hear of workouts.
  return (
    <MealExpenseProvider source={registry.mealExpense()}>
      <WorkoutTodayProvider source={registry.workoutToday()}>
        {registry.backgrounds().map(({ id, Component }) => (
          <Component key={id} />
        ))}
        <Tabs
          screenOptions={{
            headerShown: false,
            // Android lifts the bar above the keyboard, where it covers what is being typed about.
            tabBarHideOnKeyboard: Platform.OS === 'android',
            tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.separator, display: form ? 'none' : 'flex' },
            tabBarActiveTintColor: colors.tint,
            tabBarInactiveTintColor: colors.textMuted,
            tabBarLabelStyle: { fontSize: 11, fontFamily: fonts.semibold },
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
      </WorkoutTodayProvider>
    </MealExpenseProvider>
  );
}
