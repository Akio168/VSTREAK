import { Pressable, View } from 'react-native';
import type { Category } from '@/modules/money/categories';
import { Icon, icons } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

/** One category out of a few, all in view. The chosen one carries a tick, not only the accent. */
export function CategoryPicker({
  categories,
  value,
  onChange,
}: {
  categories: readonly Category[];
  value: string;
  onChange: (id: string) => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Category" style={styles.row}>
      {categories.map((category) => {
        const selected = category.id === value;
        return (
          <Pressable
            key={category.id}
            accessibilityRole="radio"
            accessibilityLabel={category.name}
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(category.id)}
            style={({ pressed }) => [styles.chip, selected && styles.selected, pressed && styles.pressed]}
          >
            {selected ? <Icon icon={icons.check} size={16} color={colors.onTint} /> : null}
            <Text variant="label" tone={selected ? 'onTint' : 'default'}>
              {category.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  chip: {
    minHeight: 44,
    minWidth: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: theme.spacing.xs,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: 999,
    backgroundColor: colors.fill,
  },
  selected: { backgroundColor: colors.tintFill },
  pressed: { opacity: 0.6 },
}));
