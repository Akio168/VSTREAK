import { TextInput, View, type KeyboardTypeOptions } from 'react-native';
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
};

export function TextField({ label, value, onChangeText, placeholder, keyboardType, error, accessibilityLabel }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      {label ? (
        <Text variant="label" tone="muted">
          {label}
        </Text>
      ) : null}
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        keyboardType={keyboardType}
        accessibilityLabel={accessibilityLabel ?? label}
        autoCapitalize="none"
        autoCorrect={false}
      />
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
}));
