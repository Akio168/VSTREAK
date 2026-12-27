import { Platform } from 'react-native';
import type { Palette } from '@/ui/theme';

/**
 * Title face of the native header. iOS uses semibold. Android's native title does not follow the weight
 * the way React Native text does: on some phones (seen on Xiaomi HyperOS, Android 15) 500 and 600 look
 * regular there. Naming the family selects the system's bold face instead.
 */
export const headerTitleFont = (os: string) =>
  os === 'android'
    ? { fontFamily: 'sans-serif', fontWeight: '700' as const }
    : { fontWeight: '600' as const };

/** Look of the native stack header, shared by the stacks that show one. */
export function headerOptions(colors: Palette) {
  return {
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.tint,
    headerTitleStyle: { color: colors.text, ...headerTitleFont(Platform.OS) },
    headerShadowVisible: false,
  };
}
