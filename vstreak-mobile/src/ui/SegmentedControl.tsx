import type { ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/ui/Text';
import { createStyles, fonts, theme } from '@/ui/theme';

type Props<T extends string> = {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  /** Names the group for screen readers. */
  label: string;
};

/** A few views of the same content, side by side in equal widths. */
export function SegmentedControl<T extends string>({ options, value, onChange, label }: Props<T>): ReactElement {
  const styles = useStyles();
  return (
    <View accessibilityLabel={label} style={styles.control}>
      <View style={styles.track} />
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            style={({ pressed }) => [styles.target, pressed && styles.pressed]}
          >
            <View style={[styles.segment, selected && styles.selected]}>
              <Text
                variant="footnote"
                tone={selected ? 'onTint' : 'default'}
                maxFontSizeMultiplier={MAX_LABEL_SCALE}
                style={[styles.label, selected && styles.selectedLabel]}
              >
                {option.label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

// Labels stop growing here, so that each stays on one line in its share of the width.
const MAX_LABEL_SCALE = 1.35;
// The control looks 32 high and takes touches over 44: the track is drawn inside the targets.
const INSET = 6;

const useStyles = createStyles(({ colors }) => ({
  control: { flexDirection: 'row', paddingHorizontal: 2 },
  track: {
    position: 'absolute',
    top: INSET,
    bottom: INSET,
    left: 0,
    right: 0,
    borderRadius: 9,
    backgroundColor: colors.fill,
  },
  target: { flex: 1, minHeight: 44, paddingVertical: INSET + 2 },
  segment: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    borderRadius: 7,
  },
  selected: { backgroundColor: colors.tintFill },
  label: { textAlign: 'center' },
  selectedLabel: { fontFamily: fonts.semibold },
  pressed: { opacity: 0.6 },
}));
