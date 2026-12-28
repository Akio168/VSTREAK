import { Card } from '@/ui/Card';
import { LinkButton } from '@/ui/LinkButton';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

/** Over the saved figures when a refresh failed: they are kept, and the owner can try again. */
export function OutdatedNotice({ retry }: { retry: () => void }) {
  const styles = useStyles();
  return (
    <Card style={styles.outdated}>
      <Text variant="footnote" tone="muted" style={styles.grow}>
        Couldn’t refresh. Showing what is saved.
      </Text>
      <LinkButton title="Retry" onPress={retry} />
    </Card>
  );
}

const useStyles = createStyles(() => ({
  outdated: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', paddingVertical: theme.spacing.xs },
  grow: { flexGrow: 1, flexShrink: 1 },
}));
