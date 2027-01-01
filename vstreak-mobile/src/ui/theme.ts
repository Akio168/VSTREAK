import { Platform, StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

/**
 * Weight for titles and headings. Some Android system fonts (seen on Xiaomi HyperOS, Android 15)
 * draw 700 with the regular face, while 600 renders bold.
 */
export const boldWeight = (os: string) => (os === 'android' ? ('600' as const) : ('700' as const));

const bold = boldWeight(Platform.OS);

export const theme = {
  // `gutter` is the margin at both sides of a screen and the padding of a large card.
  spacing: { xs: 4, sm: 8, md: 16, gutter: 20, lg: 24, xl: 32 },
  radius: { sm: 12, tile: 14, md: 16, lg: 22 },
  font: {
    display: { fontSize: 56, fontWeight: bold },
    largeTitle: { fontSize: 34, fontWeight: bold, letterSpacing: -0.6 },
    title: { fontSize: 28, fontWeight: bold },
    heading: { fontSize: 20, fontWeight: bold },
    headline: { fontSize: 17, fontWeight: '600' as const },
    body: { fontSize: 17, fontWeight: '400' as const },
    label: { fontSize: 15, fontWeight: '600' as const },
    subhead: { fontSize: 15, fontWeight: '400' as const },
    /** A figure beside a ring or in a row of figures. */
    stat: { fontSize: 22, fontWeight: '600' as const, letterSpacing: -0.3, fontVariant: ['tabular-nums' as const] },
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
