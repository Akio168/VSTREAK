import { Ionicons } from '@expo/vector-icons';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { Platform, type ColorValue } from 'react-native';

/** One drawing in both sets: an SF Symbol for iOS and the matching Ionicons glyph elsewhere. */
export type IconSpec = { symbol?: Extract<SymbolViewProps['name'], string>; ion: string };

export const icons = {
  today: { symbol: 'house', ion: 'home-outline' },
  camera: { symbol: 'camera', ion: 'camera-outline' },
  gym: { symbol: 'dumbbell', ion: 'barbell-outline' },
  profile: { symbol: 'person', ion: 'person-outline' },
  chevron: { symbol: 'chevron.right', ion: 'chevron-forward' },
  plus: { symbol: 'plus', ion: 'add' },
  money: { symbol: 'wallet.pass', ion: 'wallet-outline' },
  food: { symbol: 'fork.knife', ion: 'restaurant-outline' },
  check: { symbol: 'checkmark', ion: 'checkmark' },
  cross: { symbol: 'xmark', ion: 'close' },
  back: { symbol: 'chevron.left', ion: 'chevron-back' },
  tasks: { symbol: 'checkmark.circle', ion: 'checkmark-circle-outline' },
  assistant: { symbol: 'sparkles', ion: 'sparkles-outline' },
  send: { symbol: 'arrow.up', ion: 'arrow-up' },
  info: { symbol: 'info.circle', ion: 'information-circle-outline' },
  stop: { symbol: 'stop.fill', ion: 'stop' },
  mic: { symbol: 'mic', ion: 'mic-outline' },
  micOff: { symbol: 'mic.slash', ion: 'mic-off-outline' },
  speaker: { symbol: 'speaker.wave.2', ion: 'volume-medium-outline' },
} as const satisfies Record<string, IconSpec>;

/** Decorative: the control or row around it carries the label. */
export function Icon({ icon, size = 22, color }: { icon: IconSpec; size?: number; color: ColorValue }) {
  const fallback = <Ionicons name={icon.ion as React.ComponentProps<typeof Ionicons>['name']} size={size} color={String(color)} />;
  if (Platform.OS !== 'ios' || !icon.symbol) return fallback;
  return <SymbolView name={icon.symbol} size={size} tintColor={color} fallback={fallback} />;
}
