import { Pressable, View } from 'react-native';
import { EstimatedLabel } from '@/modules/food/components/EstimatedLabel';
import { macroLine, spokenMacros } from '@/modules/food/describe';
import { PORTION_LABEL, portionOf, PORTIONS, type ItemDraft, type Portion } from '@/modules/food/draft';
import type { FoodItem } from '@/modules/food/types';
import { grouped } from '@/ui/format';
import { Chevron } from '@/ui/List';
import { LinkButton } from '@/ui/LinkButton';
import { Text } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { createStyles, theme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

const MAX_TEXT = 80;

export const isBlank = (draft: ItemDraft) =>
  draft.original === null &&
  [draft.name, draft.portion, draft.kcal, draft.proteinG, draft.carbsG, draft.fatG].every((value) => value.trim() === '');

/** What a food says about itself: its portion, calories and macros. */
function Facts({ item, portion }: { item: FoodItem | null; portion: string }) {
  return (
    <>
      {portion ? (
        <Text variant="footnote" tone="muted">
          {portion}
        </Text>
      ) : null}
      <Text>
        {item ? `${grouped(item.kcal)} kcal` : '– kcal'}
        {item?.isEstimate ? (
          <>
            {' '}
            <EstimatedLabel />
          </>
        ) : null}
      </Text>
      {item ? (
        <Text variant="footnote" tone="muted">
          {macroLine(item)}
        </Text>
      ) : null}
    </>
  );
}

const spokenFood = (name: string, portion: string, item: FoodItem | null, problem?: string) =>
  [
    name,
    portion,
    item ? `${grouped(item.kcal)} kcal` : '',
    item?.isEstimate ? 'estimated' : '',
    item ? spokenMacros(item) : '',
    problem ?? '',
  ]
    .filter(Boolean)
    .join(', ');

/** A food of a saved meal, to read only. */
export function FoodRow({ item }: { item: FoodItem }) {
  const styles = useStyles();
  return (
    <View accessible accessibilityLabel={spokenFood(item.name, item.portion, item)} style={styles.head}>
      <View style={styles.titles}>
        <Text>{item.name}</Text>
        <Facts item={item} portion={item.portion} />
      </View>
    </View>
  );
}

type Props = {
  draft: ItemDraft;
  /** What the fields add up to, or null while they cannot be read. */
  item: FoodItem | null;
  open: boolean;
  problem?: string;
  onToggle: () => void;
  onChange: (changes: Partial<ItemDraft>) => void;
  onRemove: () => void;
  /** Given for a food whose portion can be chosen as a multiple of the estimate. */
  onPortion?: (times: Portion) => void;
};

function PortionPicker({ name, value, onChange }: { name: string; value: Portion; onChange: (times: Portion) => void }) {
  const styles = useStyles();
  const large = useLargeText();
  return (
    <View style={styles.portion}>
      <Text variant="label">How much did you eat?</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={`Portion of ${name}`} style={styles.times}>
        {PORTIONS.map((times) => (
          <Pressable
            key={times}
            accessibilityRole="radio"
            accessibilityState={{ checked: times === value }}
            accessibilityLabel={`${PORTION_LABEL[times].replace('×', ' times')} the estimate`}
            onPress={() => onChange(times)}
            style={({ pressed }) => [
              styles.time,
              large && styles.timeLarge,
              times === value && styles.timeOn,
              pressed && styles.dim,
            ]}
          >
            <Text variant="label">{PORTION_LABEL[times]}</Text>
          </Pressable>
        ))}
      </View>
      <Text variant="footnote" tone="muted">
        Changes calories, protein, carbs and fat together.
      </Text>
    </View>
  );
}

/** One food in the form: a summary that opens to its six fields. */
export function ItemFields({ draft, item, open, problem, onToggle, onChange, onRemove, onPortion }: Props) {
  const styles = useStyles();
  const large = useLargeText();
  const blank = isBlank(draft);
  const name = draft.name.trim() || 'New food';
  const nameProblem = problem === 'Enter a name.' ? problem : undefined;
  const kcalProblem = problem?.startsWith('Enter calories') ? problem : undefined;
  const otherProblem = problem && !nameProblem && !kcalProblem ? problem : undefined;
  const half = large ? styles.full : styles.half;

  const number = (label: string, key: 'kcal' | 'proteinG' | 'carbsG' | 'fatG', placeholder: string, error?: string) => (
    <View style={half}>
      <TextField
        label={label}
        value={draft[key]}
        onChangeText={(text) => onChange({ [key]: text })}
        placeholder={placeholder}
        keyboardType="decimal-pad"
        error={error}
        outlineError
      />
    </View>
  );

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={spokenFood(name, draft.portion.trim(), blank ? null : item, open ? undefined : problem)}
        onPress={onToggle}
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        <View style={[styles.summary, large && styles.stacked]}>
          <View style={!large && styles.titles}>
            <Text variant="headline">{name}</Text>
            {!blank && draft.portion.trim() ? (
              <Text variant="footnote" tone="muted">
                {draft.portion.trim()}
              </Text>
            ) : null}
            {!blank && item ? (
              <Text variant="footnote" tone="muted">
                {macroLine(item)}
              </Text>
            ) : null}
            {!open && problem ? (
              <Text variant="caption" tone="danger">
                {problem}
              </Text>
            ) : null}
          </View>
          {blank ? null : (
            <View style={!large && styles.figure}>
              <Text variant="headline" style={styles.numeric}>
                {item ? `${grouped(item.kcal)} kcal` : '– kcal'}
              </Text>
              {item?.isEstimate ? <EstimatedLabel /> : null}
            </View>
          )}
        </View>
        <Chevron open={open} />
      </Pressable>
      {open ? (
        <View style={styles.fields}>
          {onPortion ? <PortionPicker name={name} value={portionOf(draft)} onChange={onPortion} /> : null}
          <TextField
            label="Name"
            value={draft.name}
            onChangeText={(text) => onChange({ name: text })}
            placeholder="Required"
            maxLength={MAX_TEXT}
            autoCapitalize="sentences"
            multiline={large}
            error={nameProblem}
            outlineError
          />
          <TextField
            label="Portion"
            value={draft.portion}
            onChangeText={(text) => onChange({ portion: text })}
            placeholder="Optional"
            maxLength={MAX_TEXT}
            autoCapitalize="sentences"
            multiline={large}
          />
          <View style={styles.grid}>
            {number('Calories (kcal)', 'kcal', 'Required', kcalProblem)}
            {number('Protein (g)', 'proteinG', 'Not known')}
            {number('Carbs (g)', 'carbsG', 'Not known')}
            {number('Fat (g)', 'fatG', 'Not known')}
          </View>
          {otherProblem ? (
            <Text variant="caption" tone="danger">
              {otherProblem}
            </Text>
          ) : null}
          <LinkButton title="Remove food" tone="danger" accessibilityLabel={`Remove ${name}`} onPress={onRemove} />
        </View>
      ) : null}
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  head: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
  },
  pressed: { backgroundColor: colors.fill },
  titles: { flex: 1 },
  summary: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  stacked: { flexDirection: 'column', alignItems: 'stretch', gap: theme.spacing.xs },
  figure: { alignItems: 'flex-end' },
  numeric: { fontVariant: ['tabular-nums'] },
  portion: { gap: theme.spacing.sm },
  times: { flexDirection: 'row', flexWrap: 'wrap', padding: 2, borderRadius: 10, backgroundColor: colors.fill },
  time: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: theme.radius.sm },
  timeLarge: { flexBasis: '50%' },
  timeOn: { backgroundColor: colors.card },
  dim: { opacity: 0.6 },
  fields: { paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.sm, gap: theme.spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: theme.spacing.sm },
  half: { width: '48%' },
  full: { width: '100%' },
}));
