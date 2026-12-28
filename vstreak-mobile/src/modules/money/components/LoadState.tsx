import { ActivityIndicator } from 'react-native';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

/** In place of content that is not there yet: loading, or failed with a way to try again. */
export function LoadState({ failed, what, retry }: { failed: boolean; what: string; retry: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Card style={styles.card}>
      {failed ? (
        <>
          <Text variant="headline" style={styles.center}>{`Couldn’t load your ${what}`}</Text>
          <Text variant="footnote" tone="muted" style={styles.center}>
            Check your connection and try again.
          </Text>
          <Button title="Try again" variant="ghost" onPress={retry} />
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.textMuted} />
          <Text variant="footnote" tone="muted" style={styles.center}>
            Loading…
          </Text>
        </>
      )}
    </Card>
  );
}

const useStyles = createStyles(() => ({
  card: { paddingVertical: theme.spacing.xl },
  center: { textAlign: 'center' },
}));
