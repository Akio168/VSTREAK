import { View } from 'react-native';
import type { Question } from '@/core/assistant/types';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { ListRow } from '@/ui/List';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

type Props = Question & {
  /** While it is being prepared again: it cannot be answered. */
  disabled?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/** A change that waits for a yes. Deleting is red text on a plain button, never a filled one. */
export function AskCard({ question, card, confirm, destructive, disabled, onConfirm, onCancel }: Props) {
  const styles = useStyles();
  return (
    <Card style={styles.card}>
      <Text variant="headline" style={styles.question}>
        {question}
      </Text>
      <ListRow icon={card.icon} title={card.title} subtitle={card.detail || undefined} />
      <View style={styles.buttons}>
        <Button title={confirm} variant={destructive ? 'danger' : 'primary'} disabled={disabled} onPress={onConfirm} />
        <Button title="Cancel" variant="ghost" disabled={disabled} onPress={onCancel} />
      </View>
    </Card>
  );
}

const useStyles = createStyles(() => ({
  // The row brings its own side padding.
  card: { paddingHorizontal: 0, gap: theme.spacing.xs },
  question: { paddingHorizontal: theme.spacing.md },
  buttons: { paddingHorizontal: theme.spacing.md, gap: theme.spacing.sm },
}));
