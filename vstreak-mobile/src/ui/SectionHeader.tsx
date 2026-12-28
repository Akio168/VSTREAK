import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

type Props = {
  title: string;
  /** A short figure at the end of the line. */
  note?: string;
  action?: { label: string; accessibilityLabel?: string; onPress: () => void };
};

export function SectionHeader({ title, note, action }: Props) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Text variant="heading" accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {note ? (
        <Text variant="subhead" tone="muted">
          {note}
        </Text>
      ) : null}
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.accessibilityLabel}
          onPress={action.onPress}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Text variant="subhead" tone="muted">
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const useStyles = createStyles(() => ({
  // At large text the action moves under the title instead of squeezing it.
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.xs },
  title: { flexGrow: 1, flexShrink: 1 },
  // A 44 pt target that does not push the title and the card below it further apart.
  action: { minHeight: 44, minWidth: 44, marginVertical: -10, alignItems: 'flex-end', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
}));
