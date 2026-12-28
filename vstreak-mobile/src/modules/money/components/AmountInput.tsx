import { TextInput, View } from 'react-native';
import { currencyOf } from '@/core/money/currencies';
import { typedAmountProblem } from '@/modules/money/components/amountProblem';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

// The big figure stops growing here, so that it stays on one line.
const MAX_SCALE = 1.35;

/** The large amount of a form, typed on the decimal keypad, with what is wrong with it under it. */
export function AmountInput({
  value,
  onChangeText,
  currency,
  autoFocus,
}: {
  value: string;
  onChangeText: (text: string) => void;
  currency: string;
  autoFocus?: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { symbol, name, digits } = currencyOf(currency);
  const problem = typedAmountProblem(value, currency);
  return (
    <View>
      <View style={styles.row}>
        <Text variant="title" tone="muted" maxFontSizeMultiplier={MAX_SCALE} accessibilityElementsHidden importantForAccessibility="no">
          {symbol}
        </Text>
        <TextInput
          accessibilityLabel={`Amount in ${name}`}
          value={value}
          onChangeText={onChangeText}
          placeholder="0"
          placeholderTextColor={colors.textMuted}
          keyboardType={digits === 0 ? 'number-pad' : 'decimal-pad'}
          autoFocus={autoFocus}
          maxLength={18}
          maxFontSizeMultiplier={MAX_SCALE}
          style={styles.input}
        />
      </View>
      {problem ? (
        <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite" style={styles.problem}>
          {problem}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'baseline', gap: theme.spacing.sm },
  input: { ...theme.font.display, color: colors.text, minWidth: 44, flexShrink: 1, padding: 0 },
  problem: { textAlign: 'center' },
}));
