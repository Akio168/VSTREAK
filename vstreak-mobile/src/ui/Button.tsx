import { ActivityIndicator, Pressable } from 'react-native';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

type Props = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
};

const labelTone = { primary: 'onTint', ghost: 'default', danger: 'danger' } as const;

export function Button({ title, onPress, variant = 'primary', disabled, loading }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const inactive = disabled || loading;
  const spinner = { primary: colors.onTint, ghost: colors.text, danger: colors.danger }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={inactive ? undefined : onPress}
      style={({ pressed }) => [styles.base, styles[variant], pressed && styles.pressed, inactive && styles.inactive]}
    >
      {loading ? (
        <ActivityIndicator color={spinner} />
      ) : (
        <Text variant="headline" tone={labelTone[variant]} style={styles.label}>
          {title}
        </Text>
      )}
    </Pressable>
  );
}

const useStyles = createStyles(({ colors }) => ({
  base: {
    minHeight: 50,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { textAlign: 'center' },
  primary: { backgroundColor: colors.tintFill },
  ghost: { backgroundColor: colors.fill },
  danger: { backgroundColor: colors.fill },
  pressed: { opacity: 0.6 },
  inactive: { opacity: 0.5 },
}));
