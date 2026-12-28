import { View } from 'react-native';
import { Text } from '@/ui/Text';
import { createStyles } from '@/ui/theme';

/** The top of a tab's first screen: a short line, usually the date, over the large title. */
export function ScreenHeader({ eyebrow, title }: { eyebrow?: string; title: string }) {
  const styles = useStyles();
  return (
    <View style={styles.titles}>
      {eyebrow ? (
        <Text variant="footnote" tone="muted" style={styles.eyebrow}>
          {eyebrow}
        </Text>
      ) : null}
      <Text variant="largeTitle" accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
}

const useStyles = createStyles(() => ({
  titles: { flexShrink: 1 },
  eyebrow: { fontWeight: '600' },
}));
