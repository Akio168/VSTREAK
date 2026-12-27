import { Ionicons } from '@expo/vector-icons';
import { Pressable, TextInput, View } from 'react-native';
import { createStyles, theme, useTheme } from '@/ui/theme';

type Props = { value: string; onChangeText: (text: string) => void; placeholder: string; onFocus?: () => void };

export function SearchField({ value, onChangeText, placeholder, onFocus }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.field}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Ionicons name="search" size={18} color={colors.textMuted} />
      </View>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        onFocus={onFocus}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        accessibilityLabel={placeholder}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          onPress={() => onChangeText('')}
          style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
        >
          <Ionicons name="close-circle" size={18} color={colors.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  field: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingLeft: theme.spacing.sm + theme.spacing.xs,
    backgroundColor: colors.fill,
  },
  // Android's text input has padding of its own, which would push the text off centre.
  input: {
    flex: 1,
    alignSelf: 'stretch',
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs,
    fontSize: theme.font.body.fontSize,
    color: colors.text,
  },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
}));
