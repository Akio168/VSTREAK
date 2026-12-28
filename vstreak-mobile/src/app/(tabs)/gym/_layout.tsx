import { Stack } from 'expo-router';
import { headerOptions } from '@/ui/headerOptions';
import { useTheme } from '@/ui/theme';

// The Gym list lies below a screen opened from a deep link or with `withAnchor`.
export const unstable_settings = { anchor: 'index' };

export default function GymLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        ...headerOptions(colors),
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Gym', headerShown: false }} />
      <Stack.Screen name="log" options={{ title: 'Log a set' }} />
      <Stack.Screen name="library" options={{ title: 'Choose an exercise' }} />
      <Stack.Screen name="history" options={{ title: 'History' }} />
      <Stack.Screen name="progress" options={{ title: 'Progress' }} />
      <Stack.Screen name="exercise/new" options={{ title: 'Exercise' }} />
      <Stack.Screen name="exercise/[id]" options={{ title: 'Exercise' }} />
      <Stack.Screen name="workout/[id]" options={{ title: 'Workout' }} />
    </Stack>
  );
}
