import type { ReactElement } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { BODY_SHAPES, VIEW_BOX } from '@/ui/body/paths';
import type { MuscleGroup, MuscleLevels } from '@/ui/bodyGroups';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

/** What every body view takes, flat or 3D. */
export type BodyViewProps = {
  levels: MuscleLevels;
  selected: MuscleGroup | null;
  onSelect: (group: MuscleGroup) => void;
  /** Read by screen readers in place of the drawing. */
  summary: string;
};

const HEIGHT = 260;
const MAX_WIDTH = (HEIGHT * VIEW_BOX.width) / VIEW_BOX.height;
const MIRROR = 'translate(100 0) scale(-1 1)';
const DIMMED = 0.22;
const VIEWS = [
  ['front', 'Front'],
  ['back', 'Back'],
] as const;

/** Front and back figures side by side, each muscle group filled with its intensity. */
export function FlatBody({ levels, selected, onSelect, summary }: BodyViewProps): ReactElement {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={summary} style={styles.row}>
      {VIEWS.map(([view, label]) => (
        <View key={view} style={styles.figure}>
          <Svg width="100%" height={HEIGHT} viewBox={`0 0 ${VIEW_BOX.width} ${VIEW_BOX.height}`}>
            {BODY_SHAPES.filter((shape) => shape.view === view).flatMap(({ group, d }, index) => {
              const picked = group !== null && group === selected;
              return [undefined, MIRROR].map((transform) => (
                <Path
                  key={`${index}-${transform ? 'right' : 'left'}`}
                  testID={group ? `muscle-${group}` : 'body-neutral'}
                  d={d}
                  transform={transform}
                  fill={colors.heat[group ? levels[group] : 0]}
                  opacity={group && selected && !picked ? DIMMED : 1}
                  stroke={picked ? colors.text : undefined}
                  strokeWidth={picked ? 0.8 : 0}
                  onPress={group ? () => onSelect(group) : undefined}
                />
              ));
            })}
          </Svg>
          <Text variant="caption" tone="muted">
            {label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const useStyles = createStyles(() => ({
  row: { flexDirection: 'row', justifyContent: 'center', gap: 18 },
  // Narrow screens shrink both figures; the drawing keeps its proportions.
  figure: { flex: 1, maxWidth: MAX_WIDTH, alignItems: 'center', gap: theme.spacing.xs },
}));
