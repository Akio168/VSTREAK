import { Switch, View } from 'react-native';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

/** A row of a `List` that is on or off. */
export function SwitchRow({ title, value, onChange }: { title: string; value: boolean; onChange: (on: boolean) => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{title}</Text>
      <Switch
        accessibilityRole="switch"
        accessibilityLabel={title}
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.tintFill, false: colors.fill }}
        // On, the track is the accent, which the default white thumb would vanish into.
        thumbColor={value ? colors.onTint : undefined}
      />
    </View>
  );
}

const useStyles = createStyles(() => ({
  row: {
    minHeight: 48,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
  },
  label: { flexGrow: 1, flexShrink: 1 },
}));
