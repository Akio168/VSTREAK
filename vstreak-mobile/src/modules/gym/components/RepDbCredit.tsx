import { Linking, Pressable } from 'react-native';
import { REPDB_CREDIT } from '@/modules/gym/credits';
import { hasDemos } from '@/modules/gym/demos/demo';
import { Text } from '@/ui/Text';
import { createStyles, theme } from '@/ui/theme';

/** Credit for the exercise images. A build without them shows none. */
export function RepDbCredit() {
  const styles = useStyles();
  if (!hasDemos) return null;
  const linkAt = REPDB_CREDIT.text.indexOf('RepDB');
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => Linking.openURL(REPDB_CREDIT.url).catch(() => undefined)}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <Text variant="caption" tone="muted" style={styles.text}>
        {REPDB_CREDIT.text.slice(0, linkAt)}
        <Text variant="caption" tone="accent">
          {REPDB_CREDIT.text.slice(linkAt)}
        </Text>
      </Text>
    </Pressable>
  );
}

const useStyles = createStyles(() => ({
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: theme.spacing.md },
  text: { textAlign: 'center' },
  pressed: { opacity: 0.6 },
}));
