import { PlusJakartaSans_400Regular } from '@expo-google-fonts/plus-jakarta-sans/400Regular';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { useFonts } from 'expo-font';
import { fonts } from '@/ui/theme';

/** Loads the app's font. True once nothing is left to wait for: loaded, or failed and drawn in the system's. */
export function useAppFonts(): boolean {
  const [loaded, error] = useFonts({
    [fonts.regular]: PlusJakartaSans_400Regular,
    [fonts.semibold]: PlusJakartaSans_600SemiBold,
    [fonts.bold]: PlusJakartaSans_700Bold,
  });
  return loaded || error !== null;
}
