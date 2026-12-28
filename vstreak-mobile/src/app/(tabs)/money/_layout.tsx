import { Stack, useRouter } from 'expo-router';
import { headerOptions } from '@/ui/headerOptions';
import { LinkButton } from '@/ui/LinkButton';
import { useTheme } from '@/ui/theme';

// The Money screen lies below a screen opened from a deep link or with `withAnchor`.
export const unstable_settings = { anchor: 'index' };

function Cancel() {
  const router = useRouter();
  return <LinkButton title="Cancel" onPress={() => router.back()} />;
}

// A form is left with Cancel, not with a back arrow.
const form = (title: string) => ({ title, headerBackVisible: false, headerLeft: () => <Cancel /> });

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
      <Stack.Screen name="all" options={{ title: 'All entries' }} />
      <Stack.Screen name="add" options={form('Add entry')} />
      <Stack.Screen name="budget" options={form('Monthly budget')} />
      <Stack.Screen name="entry/[id]" options={form('Edit entry')} />
    </Stack>
  );
}
