import { useRouter } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { href } from '@/core/href';
import { Icon, icons } from '@/ui/Icon';
import { useTheme } from '@/ui/theme';

function HeaderButton({ from }: { from: string }) {
  const router = useRouter();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Assistant"
      onPress={() => router.push(href(`/assistant?from=${from}`))}
      style={({ pressed }) => [styles.header, pressed && styles.pressed]}
    >
      <Icon icon={icons.assistant} color={colors.tint} />
    </Pressable>
  );
}

/** The screen options that put the button at the trailing edge of a native header. `from` is the module's id. */
export const assistantHeader = (from: string) => ({ headerRight: () => <HeaderButton from={from} /> });

const styles = StyleSheet.create({
  header: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
