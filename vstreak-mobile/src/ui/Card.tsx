import { View, type ViewProps } from 'react-native';
import { createStyles, theme } from '@/ui/theme';

export function Card({ style, ...rest }: ViewProps) {
  const styles = useStyles();
  return <View {...rest} style={[styles.card, style]} />;
}

const useStyles = createStyles(({ colors }) => ({
  card: {
    backgroundColor: colors.card,
    borderRadius: theme.radius.lg,
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
}));
