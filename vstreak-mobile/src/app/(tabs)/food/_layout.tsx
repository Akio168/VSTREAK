import { Stack } from 'expo-router';
import { assistantHeader } from '@/core/assistant/AssistantButton';
import { headerOptions } from '@/ui/headerOptions';
import { useTheme } from '@/ui/theme';

// The Food list lies below a screen opened from a deep link or with `withAnchor`.
export const unstable_settings = { anchor: 'index' };

export default function FoodLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        ...headerOptions(colors),
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Food', headerShown: false }} />
      {/* The photo reaches across the screen, which has its own way to close. */}
      <Stack.Screen name="add" options={{ title: 'Add meal', headerShown: false }} />
      <Stack.Screen name="suggest" options={{ title: 'What should I eat?' }} />
      <Stack.Screen name="targets" options={{ title: 'Targets' }} />
      <Stack.Screen name="meal/[id]" options={{ title: 'Meal', ...assistantHeader('food') }} />
      <Stack.Screen name="edit/[id]" options={{ title: 'Edit meal' }} />
    </Stack>
  );
}
