import { Pressable, TextInput, useWindowDimensions, View } from 'react-native';
import { MAX_TEXT } from '@/core/assistant/turn';
import { Icon, icons } from '@/ui/Icon';
import { createStyles, theme, useTheme } from '@/ui/theme';

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  onSend: () => void;
  /** An answer is under way: Stop takes the place of Send. */
  working: boolean;
  onStop: () => void;
  /** False while nothing can be sent, whatever is typed. */
  canSend: boolean;
  /** Left out where the app cannot turn speech into text. */
  mic?: { state: 'idle' | 'listening' | 'off'; onPress: () => void };
};

const LINE = 22;
const PADDING = 11;
const MAX_LINES = 5;

export function Composer({ value, onChangeText, onSend, working, onStop, canSend, mic }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const listening = mic?.state === 'listening';
  // Not before the words are all there.
  const off = !canSend || listening || value.trim() === '';
  return (
    <View style={styles.row}>
      <View style={styles.field}>
        <TextInput
          style={[styles.input, mic && styles.beforeMic, { maxHeight: MAX_LINES * LINE * fontScale + PADDING * 2 }]}
          value={value}
          onChangeText={onChangeText}
          placeholder="Message"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="Message"
          maxLength={MAX_TEXT}
          multiline
        />
        {mic ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              listening ? 'Stop listening' : mic.state === 'off' ? 'Voice input unavailable' : 'Speak'
            }
            accessibilityState={{ selected: listening }}
            onPress={mic.onPress}
            style={({ pressed }) => [styles.mic, listening && styles.live, pressed && styles.pressed]}
          >
            <Icon
              icon={mic.state === 'off' ? icons.micOff : icons.mic}
              color={listening ? colors.onTint : mic.state === 'off' ? colors.textMuted : colors.text}
            />
          </Pressable>
        ) : null}
      </View>
      {working ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Stop"
          onPress={onStop}
          style={({ pressed }) => [styles.send, pressed && styles.pressed]}
        >
          <Icon icon={icons.stop} size={18} color={colors.onTint} />
        </Pressable>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: off }}
          disabled={off}
          onPress={onSend}
          style={({ pressed }) => [styles.send, off && styles.off, pressed && styles.pressed]}
        >
          <Icon icon={icons.send} color={colors.onTint} />
        </Pressable>
      )}
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    backgroundColor: colors.background,
  },
  field: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', borderRadius: 22, backgroundColor: colors.fill },
  input: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: theme.spacing.md,
    paddingTop: PADDING,
    paddingBottom: PADDING,
    ...theme.font.body,
    color: colors.text,
  },
  beforeMic: { paddingRight: theme.spacing.xs },
  mic: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  live: { backgroundColor: colors.tintFill },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.tintFill, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.35 },
  pressed: { opacity: 0.6 },
}));
