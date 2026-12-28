import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import { EstimatedLabel } from '@/modules/food/components/EstimatedLabel';
import { totalsOf, type Nutrient } from '@/modules/food/totals';
import type { FoodItem } from '@/modules/food/types';
import { Card } from '@/ui/Card';
import { grouped } from '@/ui/format';
import { Text } from '@/ui/Text';
import { boldWeight, createStyles, theme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

// Already large, so it stops growing before the rest of the text does.
const HERO_GROWTH = 1.9;

const NUTRIENTS: { key: Nutrient; label: string }[] = [
  { key: 'proteinG', label: 'Protein' },
  { key: 'carbsG', label: 'Carbs' },
  { key: 'fatG', label: 'Fat' },
];

type Props = {
  title: string;
  items: readonly FoodItem[];
  /** The calories as the largest thing on the screen. */
  hero?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** The sum of some foods. Read aloud as one item. */
export function TotalCard({ title, items, hero = false, style }: Props) {
  const styles = useStyles();
  const large = useLargeText();
  const totals = totalsOf(items);
  // With no value at all there is no sum, and a zero would claim there is one.
  const unknown = (key: Nutrient) => items.every((item) => item[key] === null);
  const missing = NUTRIENTS.filter(({ key }) => totals.incomplete.includes(key));

  return (
    <Card accessible style={style}>
      <Text variant="footnote" tone="muted">
        {title}
      </Text>
      <View style={styles.total}>
        {hero ? (
          <Text style={styles.hero} maxFontSizeMultiplier={HERO_GROWTH}>
            {grouped(totals.kcal)}
            <Text variant="headline" tone="muted">
              {' kcal'}
            </Text>
          </Text>
        ) : (
          <Text variant="number">{`${grouped(totals.kcal)} kcal`}</Text>
        )}
        {totals.isEstimate ? <EstimatedLabel /> : null}
      </View>
      <View style={[styles.macros, large && styles.stacked]}>
        {NUTRIENTS.map(({ key, label }) => (
          <View key={key} style={!large && styles.cell}>
            <View style={styles.name}>
              {hero && key === 'proteinG' ? <View style={styles.dot} /> : null}
              <Text variant="footnote" tone="muted">
                {label}
              </Text>
            </View>
            <Text variant="headline" accessibilityLabel={unknown(key) ? 'not known' : undefined}>
              {unknown(key) ? '–' : `${grouped(totals[key])} g`}
            </Text>
          </View>
        ))}
      </View>
      {missing.length > 0 ? (
        <Text variant="footnote" tone="muted">
          {`Some foods have no ${missing.length === 1 ? missing[0].label.toLowerCase() : 'protein, carbs or fat'} value.`}
        </Text>
      ) : null}
    </Card>
  );
}

const useStyles = createStyles(({ colors }) => ({
  total: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: theme.spacing.xs },
  macros: {
    flexDirection: 'row',
    gap: theme.spacing.sm,
    borderTopWidth: 0.5,
    borderTopColor: colors.separator,
    paddingTop: theme.spacing.sm,
  },
  stacked: { flexDirection: 'column' },
  cell: { flex: 1 },
  hero: { fontSize: 64, fontWeight: boldWeight(Platform.OS), fontVariant: ['tabular-nums'], color: colors.text },
  name: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.protein },
}));
