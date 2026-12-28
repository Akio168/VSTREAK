import { ActivityIndicator, Pressable, View } from 'react-native';
import { Icon, type IconSpec } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

type Props = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'ghost' | 'danger';
  disabled?: boolean;
  loading?: boolean;
  /** Drawn before the title. */
  icon?: IconSpec;
  /** When the title is too short to say it to a screen reader. */
  accessibilityLabel?: string;
};

const labelTone = { primary: 'onTint', ghost: 'default', danger: 'danger' } as const;

export function Button({ title, onPress, variant = 'primary', disabled, loading, icon, accessibilityLabel }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const inactive = disabled || loading;
  const content = { primary: colors.onTint, ghost: colors.text, danger: colors.danger }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={inactive ? undefined : onPress}
      style={({ pressed }) => [styles.base, styles[variant], pressed && styles.pressed, inactive && styles.inactive]}
    >
      {loading ? (
        <ActivityIndicator color={content} />
      ) : (
        <View style={styles.row}>
          {icon ? <Icon icon={icon} color={content} /> : null}
          <Text variant="headline" tone={labelTone[variant]} style={styles.label}>
            {title}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const useStyles = createStyles(({ colors }) => ({
  base: {
    minHeight: 52,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: theme.spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  label: { textAlign: 'center', flexShrink: 1 },
  primary: { backgroundColor: colors.tintFill },
  ghost: { backgroundColor: colors.fill },
  danger: { backgroundColor: colors.fill },
  pressed: { opacity: 0.6 },
  inactive: { opacity: 0.5 },
}));
