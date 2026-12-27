import type { Palette } from '@/ui/theme';

/** Look of the native stack header, shared by the stacks that show one. */
export function headerOptions(colors: Palette) {
  return {
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.tint,
    // Semibold as on iOS. Android's default title face (medium) renders as regular on some phones.
    headerTitleStyle: { color: colors.text, fontWeight: '600' as const },
    headerShadowVisible: false,
  };
}
