import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { extremes, shortDate, type ChartPoint } from '@/ui/charts/points';
import { Text } from '@/ui/Text';

export const PLOT_HEIGHT = 120;
const DEFAULT_WIDTH = 300;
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
  const { high, low } = extremes(points);
  const xs = centres(width);
  const first = points[0];
  const last = points[points.length - 1];

  const band = (index: number | null) => (
    <View style={styles.band}>
      {index === null ? null : (
        <Text
          variant="caption"
          numberOfLines={1}
          style={[styles.extreme, { left: Math.min(Math.max(0, xs[index] - LABEL_WIDTH / 2), width - LABEL_WIDTH) }]}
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
      {band(high)}
      {children(width)}
      {band(low)}
      <View style={styles.footer}>
        <Text variant="caption" tone="muted">{`${format(first.value)} · ${shortDate(first.label)}`}</Text>
        <Text variant="caption" tone="muted">{`${format(last.value)} · ${shortDate(last.label)}`}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  band: { height: 16 },
  extreme: { position: 'absolute', width: LABEL_WIDTH, textAlign: 'center' },
  footer: { flexDirection: 'row', justifyContent: 'space-between' },
});
