import { Pressable, View } from 'react-native';
import { Icon, icons } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { createStyles, fonts, theme, useTheme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

/** A part of the second line. `alert` draws it in the danger colour. */
export type MetaPart = { text: string; alert?: boolean };

type Props = {
  title: string;
  meta: MetaPart[];
  done: boolean;
  /** A day that has not come yet cannot be ticked. */
  later?: boolean;
  onToggle: () => void;
  onOpen: () => void;
  /** Shows a Move button, as on a missed task. */
  onMove?: () => void;
};

export function TaskRow({ title, meta, done, later = false, onToggle, onOpen, onMove }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const large = useLargeText();
  const spoken = [title, ...meta.map((m) => m.text)].join(', ');
  const move = onMove ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Move ${title}`}
      onPress={onMove}
      style={({ pressed }) => [styles.move, large && styles.moveUnder, pressed && styles.pressed]}
    >
      <Text variant="label">Move</Text>
    </Pressable>
  ) : null;

  return (
    <View>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={title}
          accessibilityState={{ checked: done, disabled: later }}
          disabled={later}
          onPress={onToggle}
          style={({ pressed }) => [styles.tick, pressed && styles.pressed]}
        >
          <View style={[styles.box, done && styles.checked, later && styles.later]}>
            {done ? <Icon icon={icons.check} size={18} color={colors.background} /> : null}
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={spoken}
          accessibilityHint="Edits the task"
          onPress={onOpen}
          style={({ pressed }) => [styles.main, pressed && styles.pressed]}
        >
          <Text variant="headline" tone={done ? 'muted' : 'default'} style={done && styles.struck}>
            {title}
          </Text>
          <Text variant="footnote" tone="muted">
            {meta.map((part, i) => (
              <Text key={part.text} variant="footnote" tone={part.alert ? 'danger' : 'muted'} style={part.alert && styles.alert}>
                {i > 0 ? ' · ' : ''}
                {part.text}
              </Text>
            ))}
          </Text>
        </Pressable>
        {large ? null : move}
      </View>
      {large ? move : null}
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, paddingHorizontal: theme.spacing.sm },
  tick: { width: 44, minHeight: 44, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  box: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checked: { backgroundColor: colors.task, borderColor: colors.task },
  later: { borderStyle: 'dashed', opacity: 0.55 },
  main: { flex: 1, minHeight: 64, justifyContent: 'center', paddingVertical: theme.spacing.sm },
  struck: { textDecorationLine: 'line-through' },
  alert: { fontFamily: fonts.semibold },
  move: {
    minWidth: 64,
    minHeight: 44,
    marginRight: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    borderRadius: 22,
    backgroundColor: colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Under the text, in line with it.
  moveUnder: { alignSelf: 'flex-start', marginLeft: 56, marginBottom: theme.spacing.sm },
  pressed: { opacity: 0.6 },
}));
