import { TextInput, View, type KeyboardTypeOptions, type TextInputProps } from 'react-native';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';

type Props = {
  label?: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  error?: string | null;
  accessibilityLabel?: string;
  /** Several lines that grow with their text. */
  multiline?: boolean;
  maxLength?: number;
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoCorrect?: boolean;
  /** False shows the text without letting it be changed. */
  editable?: boolean;
  /** Also marks the field itself, not only the line under it, when there is an error. */
  outlineError?: boolean;
  /** Stands inside the field before the text, such as a currency symbol. */
  prefix?: string;
  autoFocus?: boolean;
};

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  error,
  accessibilityLabel,
  multiline,
  maxLength,
  autoCapitalize = 'none',
  autoCorrect = false,
  editable = true,
  outlineError,
  prefix,
  autoFocus,
}: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const box = [styles.input, multiline && styles.multiline, outlineError && error ? styles.outline : null, !editable && styles.locked];
  const input = (style: TextInputProps['style']) => (
    <TextInput
      style={style}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.textMuted}
      keyboardType={keyboardType}
      accessibilityLabel={accessibilityLabel ?? label}
      autoCapitalize={autoCapitalize}
      autoCorrect={autoCorrect}
      multiline={multiline}
      maxLength={maxLength}
      editable={editable}
      autoFocus={autoFocus}
    />
  );
  return (
    <View style={styles.wrap}>
      {label ? (
        <Text variant="label" tone="muted">
          {label}
        </Text>
      ) : null}
      {prefix === undefined ? (
        input(box)
      ) : (
        <View style={[box, styles.row]}>
          <Text tone={value ? 'default' : 'muted'} accessibilityElementsHidden importantForAccessibility="no">
            {prefix}
          </Text>
          {input(styles.bare)}
        </View>
      )}
      {error ? (
        <Text variant="caption" tone="danger">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  wrap: { gap: theme.spacing.xs },
  input: {
    minHeight: 48,
    borderRadius: 10,
    fontSize: theme.font.body.fontSize,
    paddingHorizontal: theme.spacing.md,
    color: colors.text,
    backgroundColor: colors.fill,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  bare: { flex: 1, minHeight: 48, padding: 0, fontSize: theme.font.body.fontSize, color: colors.text },
  multiline: { minHeight: 72, paddingVertical: theme.spacing.sm + theme.spacing.xs, textAlignVertical: 'top' },
  outline: { borderWidth: 1, borderColor: colors.danger },
  locked: { opacity: 0.5 },
}));
