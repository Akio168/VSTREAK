import { useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { extremes, shortDate, type ChartPoint } from '@/ui/charts/points';
import { Text } from '@/ui/Text';
import { theme } from '@/ui/theme';

export const PLOT_HEIGHT = 120;
const DEFAULT_WIDTH = 300;
// Sizes at a font scale of 1; both grow with the system text size.
const BAND_HEIGHT = 16;
const LABEL_WIDTH = 88;

type Props = {
  points: readonly ChartPoint[];
  format: (value: number) => string;
  summary: string;
  /** Horizontal pixel centre of each point, for the high and low labels. */
  centres: (width: number) => number[];
  children: (width: number) => ReactNode;
};

/**
 * The high label sits in its own band above the plot and the low label in one below, so they can never
 * collide. The first and last values are in a footer row.
 */
export function ChartFrame({ points, format, summary, centres, children }: Props) {
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  const { fontScale } = useWindowDimensions();
  const bandHeight = BAND_HEIGHT * Math.max(1, fontScale);
  const labelWidth = Math.min(width, LABEL_WIDTH * fontScale);
  const { high, low } = extremes(points);
  const xs = centres(width);
  const first = points[0];
  const last = points[points.length - 1];

  const band = (testID: string, index: number | null) => (
    <View testID={testID} style={{ height: bandHeight }}>
      {index === null ? null : (
        <Text
          variant="caption"
          numberOfLines={1}
          style={[
            styles.extreme,
            { width: labelWidth, left: Math.min(Math.max(0, xs[index] - labelWidth / 2), width - labelWidth) },
          ]}
        >
          {format(points[index].value)}
        </Text>
      )}
    </View>
  );

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={summary}
      onLayout={(e) => {
        const measured = e.nativeEvent.layout.width;
        if (measured > 0) setWidth(measured);
      }}
    >
      {band('chart-band-high', high)}
      {children(width)}
      {band('chart-band-low', low)}
      <View style={styles.footer}>
        <Text variant="caption" tone="muted">{`${format(first.value)} · ${shortDate(first.label)}`}</Text>
        <Text variant="caption" tone="muted">{`${format(last.value)} · ${shortDate(last.label)}`}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  extreme: { position: 'absolute', textAlign: 'center' },
  footer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: theme.spacing.sm },
});
