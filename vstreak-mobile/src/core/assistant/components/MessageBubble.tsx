import { View } from 'react-native';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

type Props = {
  /** The person's messages are filled and on the right; answers are plain text on the left. */
  from: 'person' | 'assistant';
  text: string;
  /** Under an answer: what it read to get there. */
  used?: string | null;
};

export function MessageBubble({ from, text, used }: Props) {
  const styles = useStyles();
  if (from === 'person') {
    return (
      <View style={styles.mine}>
        <Text tone="onTint" accessibilityLabel={`You: ${text}`} selectable>
          {text}
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.answer}>
      <Text selectable>{text}</Text>
      {used ? (
        <Text variant="footnote" tone="muted">
          {used}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  mine: {
    alignSelf: 'flex-end',
    maxWidth: '82%',
    backgroundColor: colors.tintFill,
    borderRadius: 20,
    borderBottomRightRadius: 6,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm + 2,
  },
  answer: { gap: theme.spacing.xs },
}));
