import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { Text } from '@/ui/Text';
import { theme, useTheme } from '@/ui/theme';

const HEIGHT = 110;
const BASELINE = 104;
/** Room around the plot for the dot on today. */
const DOT = 4;
const TOP = 6;
const DEFAULT_WIDTH = 270;
const MAX_AXIS_SCALE = 1.6;

/** Spending added up day by day, over a dashed line from zero to the budget at month end. */
export function PaceChart({
  daily,
  days,
  budget,
  startLabel,
  endLabel,
  summary,
}: {
  /** The total spent by the end of each day so far. */
  daily: readonly { day: number; spent: number }[];
  /** Days in the month. */
  days: number;
  budget: number;
  startLabel: string;
  endLabel: string;
  summary: string;
}) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const max = Math.max(1, budget, ...daily.map((d) => d.spent));
  const x = (day: number) => DOT + (day / days) * (width - 2 * DOT);
  const y = (amount: number) => BASELINE - (amount / max) * (BASELINE - TOP);
  const today = daily.at(-1);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={summary}
      onLayout={(e) => {
        const measured = e.nativeEvent.layout.width;
        if (measured > 0) setWidth(measured);
      }}
      style={styles.chart}
    >
      <View style={styles.legend}>
        <Text variant="footnote" tone="muted">
          Solid: spent
        </Text>
        <Text variant="footnote" tone="muted">
          Dashed: budget
        </Text>
      </View>
      <Svg width={width} height={HEIGHT}>
        <Line x1={0} x2={width} y1={BASELINE + 0.5} y2={BASELINE + 0.5} stroke={colors.separator} strokeWidth={1} />
        <Path
          testID="pace-budget"
          d={`M${x(0)} ${y(0)} L${x(days)} ${y(budget)}`}
          stroke={colors.textMuted}
          strokeWidth={2}
          strokeDasharray="4 5"
          strokeLinecap="round"
          fill="none"
        />
        {today ? (
          <>
            <Path
              testID="pace-spent"
              d={`M${x(0)} ${y(0)} ${daily.map((d) => `L${x(d.day)} ${y(d.spent)}`).join(' ')}`}
              stroke={colors.money}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <Circle testID="pace-today" cx={x(today.day)} cy={y(today.spent)} r={DOT} fill={colors.money} />
          </>
        ) : null}
      </Svg>
      <View style={styles.row}>
        <Text variant="caption" tone="muted" maxFontSizeMultiplier={MAX_AXIS_SCALE}>
          {startLabel}
        </Text>
        <Text variant="caption" tone="muted" maxFontSizeMultiplier={MAX_AXIS_SCALE}>
          {endLabel}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { gap: theme.spacing.xs },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: theme.spacing.md, rowGap: theme.spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: theme.spacing.md },
});
