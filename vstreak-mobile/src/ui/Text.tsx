import { Text as RNText, type TextProps } from 'react-native';
import { theme, useTheme } from '@/ui/theme';

type Variant = keyof typeof theme.font;
type Tone = 'default' | 'muted' | 'accent' | 'danger' | 'onTint';

export function Text({
  variant = 'body',
  tone = 'default',
  style,
  ...rest
}: TextProps & { variant?: Variant; tone?: Tone }) {
  const { colors } = useTheme();
  const color = {
    default: colors.text,
    muted: colors.textMuted,
    accent: colors.tint,
    danger: colors.danger,
    onTint: colors.onTint,
  }[tone];
  return <RNText {...rest} style={[theme.font[variant], { color }, style]} />;
}
