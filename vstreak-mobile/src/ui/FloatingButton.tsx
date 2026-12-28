import { Pressable } from 'react-native';
import { Icon, type IconSpec } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

/** A screen's main action as a pill over the content. Pass it to `Screen` as `floating`. */
export function FloatingButton({ title, icon, onPress }: { title: string; icon: IconSpec; onPress: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <Icon icon={icon} color={colors.onTint} />
      <Text variant="headline" tone="onTint" style={styles.label}>
        {title}
      </Text>
    </Pressable>
  );
}

const useStyles = createStyles(({ colors }) => ({
  pill: {
    minHeight: 56,
    borderRadius: 28,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    backgroundColor: colors.tintFill,
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
  },
  label: { flexShrink: 1 },
  pressed: { opacity: 0.8 },
}));
