import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { barPath, niceCeiling } from '@/ui/charts/points';
import { Text } from '@/ui/Text';
import { theme, useTheme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

const HEIGHT = 128;
/** Room between the line at the top of the scale and the tallest column. */
const HEADROOM = 6;
const BASELINE = HEIGHT - 1;
const DEFAULT_WIDTH = 270;
/** Between the two columns of a pair. */
const GAP = 3;
// Axis and month text stops growing here, so 12 months stay on one line.
const MAX_AXIS_SCALE = 1.6;

/** Two amounts per month, side by side from zero: `a` on the left, `b` on the right. */
export function PairedBars({
  data,
  aName,
  bName,
  aColor,
  bColor,
  summary,
  format,
}: {
  data: readonly { label: string; a: number; b: number }[];
  aName: string;
  bName: string;
  aColor: string;
  bColor: string;
  summary: string;
  /** Writes the amount at the top of the scale. */
  format: (value: number) => string;
}) {
  const { colors } = useTheme();
  const largeText = useLargeText();
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  if (data.length === 0) return null;

  const max = niceCeiling(Math.max(...data.flatMap((d) => [d.a, d.b])));
  const crowded = data.length > 6;
  const slot = width / data.length;
  const barWidth = Math.max(1, Math.min(crowded ? 8 : 14, (slot - GAP - 2) / 2));
  const column = (value: number, x: number, color: string, key: string) =>
    value > 0 ? (
      <Path
        key={key}
        testID="paired-bar"
        // A very small amount still shows.
        d={barPath(x, BASELINE, barWidth, Math.max(2, (value / max) * (BASELINE - HEADROOM)))}
        fill={color}
      />
    ) : null;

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
        {[
          [`${aName} (left)`, aColor],
          [`${bName} (right)`, bColor],
        ].map(([name, color]) => (
          <View key={name} style={styles.key}>
            <View style={[styles.swatch, { backgroundColor: color }]} />
            <Text variant="footnote" tone="muted">
              {name}
            </Text>
          </View>
        ))}
      </View>
      {max > 0 ? (
        <Text variant="caption" tone="muted" maxFontSizeMultiplier={MAX_AXIS_SCALE} style={styles.max}>
          {format(max)}
        </Text>
      ) : null}
      <Svg width={width} height={HEIGHT}>
        {max > 0 ? <Line x1={0} x2={width} y1={0.5} y2={0.5} stroke={colors.separator} strokeWidth={1} /> : null}
        {data.map((d, i) => {
          const middle = (i + 0.5) * slot;
          return [
            column(d.a, middle - GAP / 2 - barWidth, aColor, `a${i}`),
            column(d.b, middle + GAP / 2, bColor, `b${i}`),
          ];
        })}
        <Line x1={0} x2={width} y1={BASELINE + 0.5} y2={BASELINE + 0.5} stroke={colors.separator} strokeWidth={1} />
      </Svg>
      <View style={styles.months}>
        {data.map((d, i) => (
          <Text
            key={i}
            variant="caption"
            tone="muted"
            numberOfLines={1}
            maxFontSizeMultiplier={MAX_AXIS_SCALE}
            style={styles.month}
          >
            {crowded || largeText ? d.label.charAt(0) : d.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { gap: theme.spacing.xs },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: theme.spacing.md, rowGap: theme.spacing.xs },
  key: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  max: { textAlign: 'right' },
  months: { flexDirection: 'row' },
  month: { flex: 1, textAlign: 'center' },
});
