import type { ReactNode } from 'react';
import { View, type ColorValue } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { createStyles, useTheme } from '@/ui/theme';

const SIZE = 148;
const STROKE = 12;
const RADIUS = (SIZE - STROKE) / 2;
const LENGTH = 2 * Math.PI * RADIUS;

/** A share of a target as a ring, with the figure inside it. The ring itself is decorative. */
export function Ring({ fraction, color, children, testID }: { fraction: number; color: ColorValue; children: ReactNode; testID?: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const circle = { cx: SIZE / 2, cy: SIZE / 2, r: RADIUS, strokeWidth: STROKE, fill: 'none' };
  return (
    <View style={styles.ring}>
      <Svg width={SIZE} height={SIZE} style={styles.drawing}>
        <Circle {...circle} stroke={colors.fill} />
        {fraction > 0 ? (
          <Circle
            testID={testID}
            {...circle}
            stroke={color}
            strokeLinecap="round"
            strokeDasharray={`${Math.min(1, fraction) * LENGTH} ${LENGTH}`}
          />
        ) : null}
      </Svg>
      {children}
    </View>
  );
}

const useStyles = createStyles(() => ({
  ring: { width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' },
  // An arc starts at three o'clock; a day starts at the top.
  drawing: { position: 'absolute', transform: [{ rotate: '-90deg' }] },
}));
