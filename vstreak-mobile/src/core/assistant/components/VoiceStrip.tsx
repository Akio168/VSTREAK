import { Linking, View } from 'react-native';
import { Pill } from '@/core/assistant/components/Pill';
import type { DictationStatus } from '@/core/assistant/dictation';
import { Icon, icons } from '@/ui/Icon';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';

type Props = {
  /** What to say while recording. */
  listening: string | null;
  /** Why there are no words. `status` decides what can be done about it. */
  message: string | null;
  status: DictationStatus;
  onAllow: () => void;
  reading: boolean;
  onStopReading: () => void;
};

const openSettings = () => void Linking.openSettings().catch(() => undefined);

/** The line above the composer: about the mic, or else about reading aloud. */
export function VoiceStrip({ listening, message, status, onAllow, reading, onStopReading }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const large = useLargeText();
  const note = listening ?? message;
  if (note) {
    return (
      <View style={[styles.strip, large && styles.stacked]}>
        <Text variant="footnote" tone="muted" style={large ? null : styles.grow}>
          {note}
        </Text>
        {status === 'askable' ? <Pill title="Allow" onPress={onAllow} /> : null}
        {status === 'denied' ? <Pill title="Open Settings" onPress={openSettings} /> : null}
      </View>
    );
  }
  if (!reading) return null;
  return (
    <View style={[styles.strip, large && styles.stacked]}>
      <View style={[styles.reading, !large && styles.grow]}>
        <Icon icon={icons.speaker} color={colors.textMuted} />
        <Text style={styles.shrink}>Reading aloud</Text>
      </View>
      <Pill title="Stop" accessibilityLabel="Stop reading" onPress={onStopReading} />
    </View>
  );
}

const useStyles = createStyles(() => ({
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    minHeight: 44,
    paddingTop: theme.spacing.xs,
    paddingHorizontal: theme.spacing.gutter,
  },
  stacked: { flexDirection: 'column', alignItems: 'flex-start' },
  reading: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  grow: { flex: 1 },
  shrink: { flexShrink: 1 },
}));
