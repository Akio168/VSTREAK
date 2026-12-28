import { Platform, StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

/**
 * Weight for titles and headings. Some Android system fonts (seen on Xiaomi HyperOS, Android 15)
 * draw 700 with the regular face, while 600 renders bold.
 */
export const boldWeight = (os: string) => (os === 'android' ? ('600' as const) : ('700' as const));

const bold = boldWeight(Platform.OS);

export const theme = {
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { sm: 8, md: 12, lg: 12 },
  font: {
    largeTitle: { fontSize: 34, fontWeight: bold },
    title: { fontSize: 28, fontWeight: bold },
    heading: { fontSize: 20, fontWeight: bold },
    headline: { fontSize: 17, fontWeight: '600' as const },
    body: { fontSize: 17, fontWeight: '400' as const },
    label: { fontSize: 15, fontWeight: '600' as const },
    footnote: { fontSize: 13, fontWeight: '400' as const },
    caption: { fontSize: 12, fontWeight: '400' as const },
    number: { fontSize: 28, fontWeight: '600' as const, fontVariant: ['tabular-nums' as const] },
  },
} as const;

export type Scheme = 'light' | 'dark';

export type Palette = {
  background: string;
  card: string;
  fill: string;
  text: string;
  textMuted: string;
  separator: string;
  /** Accent for text, icons and thin marks. */
  tint: string;
  /** Accent for filled controls; carries `onTint` text. */
  tintFill: string;
  onTint: string;
  danger: string;
  /** The protein of food: its bar and its dot. */
  protein: string;
  /** Backdrop and text of exercise demos. The same in both appearances, because the images have this backdrop. */
  demoBackground: string;
  demoText: string;
  /** Muscle intensity, level 0 (not trained) to 4 (hardest). */
  heat: readonly [string, string, string, string, string];
  /** Parts of the 3D body that no muscle group covers, and the bones and skin behind the muscles. */
  bodyNeutral: string;
  bodyBackdrop: string;
};

export const palettes: Record<Scheme, Palette> = {
  dark: {
    background: '#000000',
    card: '#1C1C1E',
    fill: '#2C2C2E',
    text: '#FFFFFF',
    textMuted: '#98989F',
    separator: '#38383A',
    tint: '#9D85FF',
    tintFill: '#7450F5',
    onTint: '#FFFFFF',
    danger: '#FF6961',
    protein: '#40D6B8',
    demoBackground: '#D5EFFA',
    demoText: '#4A5A63',
    heat: ['#6C6C74', '#96605D', '#BF4A42', '#E8463B', '#FF7A6B'],
    bodyNeutral: '#87878F',
    bodyBackdrop: '#77777F',
  },
  light: {
    background: '#F2F2F7',
    card: '#FFFFFF',
    fill: '#E9E9EE',
    text: '#000000',
    textMuted: '#636366',
    separator: '#D8D8DC',
    tint: '#5B3DD6',
    tintFill: '#6344E0',
    onTint: '#FFFFFF',
    danger: '#C4000F',
    protein: '#007A66',
    demoBackground: '#D5EFFA',
    demoText: '#4A5A63',
    heat: ['#E5E5EA', '#FFD2CE', '#FF968E', '#F2483D', '#B80F12'],
    bodyNeutral: '#D6D6DB',
    bodyBackdrop: '#C4C4CA',
  },
};

export type AppTheme = { scheme: Scheme; colors: Palette };

const themes: Record<Scheme, AppTheme> = {
  dark: { scheme: 'dark', colors: palettes.dark },
  light: { scheme: 'light', colors: palettes.light },
};

/** Follows the system appearance. An unknown appearance counts as dark. */
export function useTheme(): AppTheme {
  return themes[useColorScheme() === 'light' ? 'light' : 'dark'];
}

type AnyStyles = Record<string, ViewStyle | TextStyle | ImageStyle>;

/** Builds one StyleSheet per appearance, once, and returns a hook that picks the current one. */
export function createStyles<T extends AnyStyles>(build: (t: AppTheme) => T): () => T {
  const sheets: Record<Scheme, T> = {
    dark: StyleSheet.create(build(themes.dark)),
    light: StyleSheet.create(build(themes.light)),
  };
  return function useStyles() {
    return sheets[useTheme().scheme];
  };
}
