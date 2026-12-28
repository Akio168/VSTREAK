import { Pressable } from 'react-native';
import { Text } from '@/ui/Text';
import { createStyles } from '@/ui/theme';

type Props = {
  title: string;
  onPress: () => void;
  tone?: 'accent' | 'danger';
  centered?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
};

/** A text button, for the actions that should not compete with a filled one. */
export function LinkButton({ title, onPress, tone = 'accent', centered, disabled, accessibilityLabel }: Props) {
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.link, centered && styles.centered, (pressed || disabled) && styles.dim]}
    >
      <Text variant="headline" tone={tone} style={centered && styles.text}>
        {title}
      </Text>
    </Pressable>
  );
}

const useStyles = createStyles(() => ({
  link: { minHeight: 44, minWidth: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  centered: { alignSelf: 'stretch', alignItems: 'center' },
  text: { textAlign: 'center' },
  dim: { opacity: 0.5 },
}));
