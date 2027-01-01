import { View } from 'react-native';
import { Pill } from '@/core/assistant/components/Pill';
import type { Card as CardData } from '@/core/assistant/types';
import { List, ListRow } from '@/ui/List';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

type Props = {
  card: CardData;
  /** Present while it can be undone. */
  onUndo?: () => void;
  /** Said where Undo was, such as "Cancelled". */
  outcome?: string | null;
  /** Under the card: why it was not done, or could not be undone. */
  note?: string | null;
};

export function ResultCard({ card, onUndo, outcome, note }: Props) {
  const styles = useStyles();
  const large = useLargeText();
  const action = onUndo ? (
    <Pill title="Undo" accessibilityLabel={`Undo, ${card.title}`} onPress={onUndo} />
  ) : outcome ? (
    <Text variant="footnote" tone="muted">
      {outcome}
    </Text>
  ) : null;
  return (
    <View style={styles.wrap}>
      <List>
        <View>
          <ListRow icon={card.icon} title={card.title} subtitle={card.detail || undefined} accessory={large ? null : action} />
          {large && action ? <View style={styles.under}>{action}</View> : null}
        </View>
      </List>
      {note ? (
        <Text variant="footnote" tone="muted" style={styles.note}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = createStyles(() => ({
  wrap: { gap: theme.spacing.sm },
  under: { alignItems: 'flex-start', paddingHorizontal: theme.spacing.md, paddingBottom: theme.spacing.md },
  note: { paddingHorizontal: theme.spacing.xs },
}));
