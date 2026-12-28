import { View, type ViewProps } from 'react-native';
import { createStyles, theme } from '@/ui/theme';

export function Card({ style, ...rest }: ViewProps) {
  const styles = useStyles();
  return <View {...rest} style={[styles.card, style]} />;
}

const useStyles = createStyles(({ scheme, colors }) => ({
  card: {
    backgroundColor: colors.card,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
    // White on off-white needs a trace of depth to read as a card.
    ...(scheme === 'light' && { boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)' }),
  },
}));
