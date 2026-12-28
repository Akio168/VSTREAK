import Svg, { Circle, Polyline } from 'react-native-svg';
import { ChartFrame, PLOT_HEIGHT } from '@/ui/charts/ChartFrame';
import { extremes, scalePoints, type ChartPoint } from '@/ui/charts/points';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';

const PAD = 6;

export function LineChart({
  points,
  format,
  summary,
  emptyText,
}: {
  points: readonly ChartPoint[];
  format: (value: number) => string;
  summary: string;
  emptyText: string;
}) {
  const { colors } = useTheme();
  if (points.length < 2) return <Text tone="muted">{emptyText}</Text>;
  const place = (width: number) => scalePoints(points, width, PLOT_HEIGHT, PAD);
  const { high, low } = extremes(points);
  const marked = [...new Set([0, high, low, points.length - 1])].filter((i): i is number => i !== null);

  return (
    <ChartFrame points={points} format={format} summary={summary} centres={(width) => place(width).map((p) => p.x)}>
      {(width) => {
        const at = place(width);
        return (
          <Svg testID="chart-plot" width={width} height={PLOT_HEIGHT}>
            <Polyline
              testID="chart-line"
              points={at.map((p) => `${p.x},${p.y}`).join(' ')}
              fill="none"
              stroke={colors.tint}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {marked.map((i) => (
              <Circle
                key={i}
                cx={at[i].x}
                cy={at[i].y}
                r={4}
                fill={colors.tint}
                stroke={colors.card}
                strokeWidth={2}
              />
            ))}
          </Svg>
        );
      }}
    </ChartFrame>
  );
}
