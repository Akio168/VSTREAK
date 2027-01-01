import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

/**
 * Plus Jakarta Sans, loaded by `useAppFonts`. One family per weight: Android cannot choose a weight within a loaded
 * family, so styles name the family and never set `fontWeight`.
 */
export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
} as const;

export const theme = {
  // `gutter` is the margin at both sides of a screen and the padding of a large card.
  spacing: { xs: 4, sm: 8, md: 16, gutter: 20, lg: 24, xl: 32 },
  radius: { sm: 12, tile: 14, md: 16, lg: 22 },
  font: {
    display: { fontSize: 56, fontFamily: fonts.bold },
    largeTitle: { fontSize: 34, fontFamily: fonts.bold, letterSpacing: -0.6 },
    title: { fontSize: 28, fontFamily: fonts.bold },
    heading: { fontSize: 20, fontFamily: fonts.bold },
    headline: { fontSize: 17, fontFamily: fonts.semibold },
    body: { fontSize: 17, fontFamily: fonts.regular },
    label: { fontSize: 15, fontFamily: fonts.semibold },
    subhead: { fontSize: 15, fontFamily: fonts.regular },
    /** A figure beside a ring or in a row of figures. */
    stat: { fontSize: 22, fontFamily: fonts.semibold, letterSpacing: -0.3, fontVariant: ['tabular-nums' as const] },
    footnote: { fontSize: 13, fontFamily: fonts.regular },
    caption: { fontSize: 12, fontFamily: fonts.regular },
    number: { fontSize: 28, fontFamily: fonts.semibold, fontVariant: ['tabular-nums' as const] },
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
  /** Data colours, for bars, rings and dots but never for text. Each keeps its meaning on every screen. */
  calories: string;
  protein: string;
  /** Training: sets and trained days. */
  muscle: string;
  /** Spending, and nothing else. Earnings are drawn in the text colour. */
  money: string;
  /** Done marks and ticks of tasks, and nothing else. */
  task: string;
  /** The day streak and nothing else. */
  streak: string;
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
    card: '#161618',
    fill: '#232326',
    text: '#FFFFFF',
    textMuted: '#9C9CA3',
    separator: '#2C2C30',
    tint: '#FFFFFF',
    tintFill: '#FFFFFF',
    onTint: '#000000',
    danger: '#FF6961',
    calories: '#FF9F0A',
    protein: '#40C8E0',
    muscle: '#FF5A4F',
    money: '#35D07F',
    task: '#7AA2FF',
    streak: '#FF7A2F',
    demoBackground: '#D5EFFA',
    demoText: '#4A5A63',
    heat: ['#6C6C74', '#96605D', '#BF4A42', '#E8463B', '#FF7A6B'],
    bodyNeutral: '#87878F',
    bodyBackdrop: '#77777F',
  },
  light: {
    background: '#F4F4F6',
    card: '#FFFFFF',
    fill: '#ECECEF',
    text: '#0B0B0C',
    textMuted: '#5C5C63',
    separator: '#E3E3E7',
    tint: '#111113',
    tintFill: '#111113',
    onTint: '#FFFFFF',
    danger: '#C4000F',
    calories: '#D06400',
    protein: '#00869A',
    muscle: '#C4231B',
    money: '#12804A',
    task: '#2F5FC4',
    streak: '#C2410C',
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
