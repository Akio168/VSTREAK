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
      {note ? <Text tone="muted">{note}</Text> : null}
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.accessibilityLabel}
          onPress={action.onPress}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Text variant="headline" tone="accent">
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const useStyles = createStyles(() => ({
  // At large text the action moves under the title instead of squeezing it.
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.spacing.sm },
  title: { flexGrow: 1, flexShrink: 1 },
  action: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
}));
