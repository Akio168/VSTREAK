import type { ReactElement } from 'react';
import { View } from 'react-native';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

/** The intensity colours from the lightest to the hardest. Level 0, not trained, is left out. */
export function HeatLegend(): ReactElement {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View accessible accessibilityLabel="Colour shows intensity, from less to more" style={styles.row}>
      <Text variant="caption" tone="muted">
        Less
      </Text>
      {colors.heat.slice(1).map((color) => (
        <View key={color} style={[styles.swatch, { backgroundColor: color }]} />
      ))}
      <Text variant="caption" tone="muted">
        More
      </Text>
    </View>
  );
}

const useStyles = createStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.xs },
  swatch: { width: 18, height: 8, borderRadius: 2 },
}));
