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
};

const LINE = 22;
const PADDING = 11;
const MAX_LINES = 5;

export function Composer({ value, onChangeText, onSend, working, onStop, canSend }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const off = !canSend || value.trim() === '';
  return (
    <View style={styles.row}>
      <TextInput
        style={[styles.input, { maxHeight: MAX_LINES * LINE * fontScale + PADDING * 2 }]}
        value={value}
        onChangeText={onChangeText}
        placeholder="Message"
        placeholderTextColor={colors.textMuted}
        accessibilityLabel="Message"
        maxLength={MAX_TEXT}
        multiline
      />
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
  input: {
    flex: 1,
    minHeight: 44,
    borderRadius: 22,
    paddingHorizontal: theme.spacing.md,
    paddingTop: PADDING,
    paddingBottom: PADDING,
    fontSize: theme.font.body.fontSize,
    color: colors.text,
    backgroundColor: colors.fill,
  },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.tintFill, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.35 },
  pressed: { opacity: 0.6 },
}));
