import Svg, { Line, Path } from 'react-native-svg';
import { ChartFrame, PLOT_HEIGHT } from '@/ui/charts/ChartFrame';
import { barPath, type ChartPoint } from '@/ui/charts/points';
import { Text } from '@/ui/Text';
import { useTheme } from '@/ui/theme';

const BASELINE = PLOT_HEIGHT - 1;

export function BarChart({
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
  const max = Math.max(0, ...points.map((p) => p.value));
  if (max === 0) return <Text tone="muted">{emptyText}</Text>;
  const centres = (width: number) => points.map((_, i) => ((i + 0.5) * width) / points.length);

  return (
    <ChartFrame points={points} format={format} summary={summary} centres={centres}>
      {(width) => {
        const barWidth = Math.min(24, Math.max(1, width / points.length - 2));
        const xs = centres(width);
        return (
          <Svg testID="chart-plot" width={width} height={PLOT_HEIGHT}>
            {points.map((p, i) =>
              p.value > 0 ? (
                <Path
                  key={p.label}
                  testID="chart-bar"
                  d={barPath(xs[i] - barWidth / 2, BASELINE, barWidth, (p.value / max) * (BASELINE - 1))}
                  fill={colors.muscle}
                />
              ) : null,
            )}
            <Line x1={0} x2={width} y1={BASELINE + 0.5} y2={BASELINE + 0.5} stroke={colors.separator} strokeWidth={1} />
          </Svg>
        );
      }}
    </ChartFrame>
  );
}
