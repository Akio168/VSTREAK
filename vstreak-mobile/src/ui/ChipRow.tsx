import { Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

type Props<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Names the group for screen readers. */
  label: string;
  /** Goes on to a second line, so that no choice is off screen. */
  wrap?: boolean;
};

/** One choice out of a few, in a row that scrolls sideways. */
export function ChipRow<T extends string>({ options, value, onChange, label, wrap = false }: Props<T>) {
  const styles = useStyles();
  const chips = options.map((option) => {
    const selected = option.value === value;
    return (
      <Pressable
        key={option.value}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        hitSlop={HIT_SLOP}
        onPress={() => onChange(option.value)}
        style={({ pressed }) => [styles.chip, selected && styles.selected, pressed && styles.pressed]}
      >
        <Text variant="label" tone={selected ? 'onTint' : 'default'}>
          {option.label}
        </Text>
      </Pressable>
    );
  });
  return wrap ? (
    <View accessibilityLabel={label} style={[styles.content, styles.wrap]}>
      {chips}
    </View>
  ) : (
    <ScrollView
      horizontal
      accessibilityLabel={label}
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.row}
      contentContainerStyle={styles.content}
    >
      {chips}
    </ScrollView>
  );
}

// A chip looks 34 high and takes touches over 44. The row's padding gives the slop room,
// because it does not reach past the parent.
const HIT_SLOP = { top: 5, bottom: 5 };

const useStyles = createStyles(({ colors }) => ({
  row: { flexGrow: 0 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  content: { gap: theme.spacing.sm, paddingVertical: 5 },
  chip: {
    minHeight: 34,
    minWidth: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: theme.spacing.xs,
    borderRadius: 999,
    backgroundColor: colors.fill,
  },
  selected: { backgroundColor: colors.tintFill },
  pressed: { opacity: 0.6 },
}));
