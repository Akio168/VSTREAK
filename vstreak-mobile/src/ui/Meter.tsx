import { View, type ColorValue } from 'react-native';
import { createStyles } from '@/ui/theme';

/** A share of a target as a bar. Decorative: the figures around it say the same. */
export function Meter({ fraction, color, height = 6, testID }: { fraction: number; color: ColorValue; height?: number; testID?: string }) {
  const styles = useStyles();
  const radius = height / 2;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.track, { height, borderRadius: radius }]}>
      <View testID={testID} style={{ height, borderRadius: radius, width: `${Math.min(1, fraction) * 100}%`, backgroundColor: color }} />
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  track: { overflow: 'hidden', backgroundColor: colors.fill },
}));
