import { Stack } from 'expo-router';
import { assistantHeader } from '@/core/assistant/AssistantButton';
import { formOptions } from '@/ui/formOptions';
import { headerOptions } from '@/ui/headerOptions';
import { useTheme } from '@/ui/theme';

// The Money screen lies below a screen opened from a deep link or with `withAnchor`.
export const unstable_settings = { anchor: 'index' };

export default function MoneyLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        ...headerOptions(colors),
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ title: 'Money', headerShown: false }} />
      <Stack.Screen name="all" options={{ title: 'All entries', ...assistantHeader('money') }} />
      <Stack.Screen name="add" options={formOptions('Add entry')} />
      <Stack.Screen name="budget" options={formOptions('Monthly budget')} />
      <Stack.Screen name="entry/[id]" options={formOptions('Edit entry')} />
    </Stack>
  );
}
