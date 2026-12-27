import { Platform } from 'react-native';
import type { Palette } from '@/ui/theme';

/**
 * Title weight of the native header: semibold on iOS. On Android it has to be 700. Seen on a Xiaomi HyperOS
 * phone (Android 15), the native toolbar title draws 500 and 600 close to regular, and 700 and up bold. React
 * Native text on the same phone is the other way round (see `boldWeight` in theme.ts), so keep the two apart.
 */
export const headerTitleWeight = (os: string) => (os === 'android' ? ('700' as const) : ('600' as const));

/** Look of the native stack header, shared by the stacks that show one. */
export function headerOptions(colors: Palette) {
  return {
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.tint,
    headerTitleStyle: { color: colors.text, fontWeight: headerTitleWeight(Platform.OS) },
    headerShadowVisible: false,
  };
}
