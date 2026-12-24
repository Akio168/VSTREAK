import { Stack } from 'expo-router';
import { theme } from '@/ui/theme';

export default function GymLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: theme.colors.background },
        headerTintColor: theme.colors.text,
        contentStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Gym', headerShown: false }} />
      <Stack.Screen name="log" options={{ title: 'Log a set' }} />
      <Stack.Screen name="library" options={{ title: 'Exercises' }} />
      <Stack.Screen name="history" options={{ title: 'History' }} />
      <Stack.Screen name="progress" options={{ title: 'Progress' }} />
      <Stack.Screen name="exercise/new" options={{ title: 'Exercise' }} />
      <Stack.Screen name="exercise/[id]" options={{ title: 'Exercise' }} />
      <Stack.Screen name="workout/[id]" options={{ title: 'Workout' }} />
    </Stack>
  );
}
