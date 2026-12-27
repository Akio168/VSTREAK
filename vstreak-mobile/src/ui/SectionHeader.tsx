import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

export function SectionHeader({ title, action }: { title: string; action?: { label: string; accessibilityLabel?: string; onPress: () => void } }) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Text variant="heading" accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.accessibilityLabel}
          onPress={action.onPress}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}
        >
          <Text tone="accent">{action.label}</Text>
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
