import { Text as RNText, type TextProps } from 'react-native';
import { theme } from '@/ui/theme';

type Variant = keyof typeof theme.font;
type Tone = 'default' | 'muted' | 'accent' | 'danger';

const toneColor: Record<Tone, string> = {
  default: theme.colors.text,
  muted: theme.colors.textMuted,
  accent: theme.colors.accent,
  danger: theme.colors.danger,
};

export function Text({
  variant = 'body',
  tone = 'default',
  style,
  ...rest
}: TextProps & { variant?: Variant; tone?: Tone }) {
  return <RNText {...rest} style={[theme.font[variant], { color: toneColor[tone] }, style]} />;
}
