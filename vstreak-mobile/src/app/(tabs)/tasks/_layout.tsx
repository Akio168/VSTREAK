import { Stack } from 'expo-router';
import { formOptions } from '@/ui/formOptions';
import { headerOptions } from '@/ui/headerOptions';
import { useTheme } from '@/ui/theme';

// The Tasks screen lies below a screen opened from a deep link or with `withAnchor`.
export const unstable_settings = { anchor: 'index' };

export default function TasksLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        ...headerOptions(colors),
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Tasks', headerShown: false }} />
      <Stack.Screen name="add" options={formOptions('New task')} />
      <Stack.Screen name="task/[id]" options={formOptions('Edit task')} />
    </Stack>
  );
}
