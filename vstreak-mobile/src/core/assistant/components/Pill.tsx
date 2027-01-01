import { Pressable } from 'react-native';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

/** The one action of a card, such as Undo. */
export function Pill({ title, onPress, accessibilityLabel }: { title: string; onPress: () => void; accessibilityLabel?: string }) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <Text variant="label">{title}</Text>
    </Pressable>
  );
}

const useStyles = createStyles(({ colors }) => ({
  pill: {
    minHeight: 44,
    minWidth: 64,
    borderRadius: 22,
    paddingHorizontal: theme.spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fill,
  },
  pressed: { opacity: 0.6 },
}));
