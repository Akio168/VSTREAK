import { fonts, type Palette } from '@/ui/theme';

/** Look of the native stack header, shared by the stacks that show one. */
export function headerOptions(colors: Palette) {
  return {
    headerStyle: { backgroundColor: colors.background },
    headerTintColor: colors.tint,
    headerTitleStyle: { color: colors.text, fontFamily: fonts.semibold },
    headerBackTitleStyle: { fontFamily: fonts.regular },
    headerShadowVisible: false,
  };
}
