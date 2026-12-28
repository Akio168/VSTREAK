import { Ionicons } from '@expo/vector-icons';
import { Pressable, View } from 'react-native';
import { SavedPhoto } from '@/modules/food/components/PhotoStrip';
import { mealName, mealTime } from '@/modules/food/describe';
import { totalsOf } from '@/modules/food/totals';
import type { Meal } from '@/modules/food/types';
import { grouped } from '@/ui/format';
import { Chevron } from '@/ui/List';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

const THUMB = 56;

export function MealRow({ meal, timeZone, onPress }: { meal: Meal; timeZone: string; onPress: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const large = useLargeText();
  const totals = totalsOf(meal.items);
  const name = mealName(meal.items);
  const time = mealTime(meal.eatenAt, timeZone);
  const noProtein = meal.items.every((item) => item.proteinG === null);
  const protein = noProtein
    ? 'protein not known'
    : `${totals.incomplete.includes('proteinG') ? 'at least ' : ''}${grouped(totals.proteinG)} g protein`;
  const kcal = `${grouped(totals.kcal)} kcal`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, time, kcal, totals.isEstimate ? 'estimated' : '', protein].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {meal.photos.length > 0 ? (
        <SavedPhoto photo={meal.photos[0]} label="Meal photo" size={THUMB} />
      ) : (
        <View style={styles.noPhoto}>
          <Ionicons name="restaurant-outline" size={24} color={colors.textMuted} />
        </View>
      )}
      <View style={[styles.body, large && styles.stacked]}>
        <View style={!large && styles.titles}>
          <Text numberOfLines={large ? undefined : 2}>{name}</Text>
          <Text variant="footnote" tone="muted">{`${time} · ${protein}${totals.isEstimate ? ' · estimated' : ''}`}</Text>
        </View>
        <View style={!large && styles.figure}>
          <Text variant="headline" style={styles.numeric}>
            {grouped(totals.kcal)}
          </Text>
          <Text variant="footnote" tone="muted">
            kcal
          </Text>
        </View>
      </View>
      <Chevron />
    </Pressable>
  );
}

const useStyles = createStyles(({ colors }) => ({
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  pressed: { backgroundColor: colors.fill },
  noPhoto: {
    width: THUMB,
    height: THUMB,
    borderRadius: theme.radius.sm,
    backgroundColor: colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: theme.spacing.xs },
  titles: { flex: 1 },
  figure: { alignItems: 'flex-end' },
  numeric: { fontVariant: ['tabular-nums'] },
}));
