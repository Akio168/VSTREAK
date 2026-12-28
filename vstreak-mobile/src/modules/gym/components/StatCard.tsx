import { View } from 'react-native';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

/** One headline number. A long value wraps inside its card. */
export function StatCard({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <Card style={styles.card}>
      {/* Read as one item. */}
      <View accessible style={styles.content}>
        <Text variant="footnote" tone="muted">
          {label}
        </Text>
        <Text variant="number">{value}</Text>
      </View>
    </Card>
  );
}

const useStyles = createStyles(() => ({
  // Cards side by side are as tall as the tallest.
  card: { flexGrow: 1 },
  content: { gap: theme.spacing.xs },
}));
