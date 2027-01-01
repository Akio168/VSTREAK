import { ActivityIndicator, View } from 'react-native';
import { Pill } from '@/core/assistant/components/Pill';
import { Card } from '@/ui/Card';
import { Icon, icons } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';
import { useReduceMotion } from '@/ui/useReduceMotion';

/** In place of the conversation while there is none: what this is, or why it cannot answer. */
export function Intro({ title, text }: { title: string; text: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.intro}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.tile}>
        <Icon icon={icons.assistant} size={30} color={colors.text} />
      </View>
      <Text variant="stat" accessibilityRole="header" style={styles.center}>
        {title}
      </Text>
      <Text tone="muted" style={styles.center}>
        {text}
      </Text>
    </View>
  );
}

/** A line under the conversation. `busy` adds a spinner, left out under Reduce Motion. */
export function Status({ text, busy }: { text: string; busy?: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  return (
    <View accessible style={styles.status}>
      {busy && reduce === false ? <ActivityIndicator color={colors.textMuted} /> : null}
      <Text tone="muted" style={styles.shrink}>
        {text}
      </Text>
    </View>
  );
}

/** Something went wrong, with a way to try again where there is one. */
export function Trouble({ text, retry }: { text: string; retry?: () => void }) {
  const styles = useStyles();
  const large = useLargeText();
  return (
    <Card style={large ? styles.stacked : styles.trouble}>
      <Text style={large ? null : styles.grow}>{text}</Text>
      {retry ? <Pill title="Try again" onPress={retry} /> : null}
    </Card>
  );
}

const useStyles = createStyles(({ colors }) => ({
  intro: { alignItems: 'center', gap: theme.spacing.sm, paddingTop: theme.spacing.xl, paddingHorizontal: theme.spacing.sm },
  tile: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: colors.fill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: theme.spacing.sm,
  },
  center: { textAlign: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.xs },
  shrink: { flexShrink: 1 },
  trouble: { flexDirection: 'row', alignItems: 'center' },
  stacked: { alignItems: 'flex-start' },
  grow: { flex: 1 },
}));
