import { StyleSheet, useColorScheme, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

export const theme = {
  colors: {
    background: '#0B0F1A',
    surface: 'rgba(255,255,255,0.06)',
    surfaceStrong: 'rgba(255,255,255,0.10)',
    /** `surface` composited over `background`; used for rings around chart dots. */
    chartSurface: '#1A1D28',
    border: 'rgba(255,255,255,0.12)',
    text: '#F5F7FA',
    textMuted: '#9AA4B2',
    accent: '#7C5CFF',
    danger: '#FF4D5E',
    success: '#2ECC71',
  },
  spacing: { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 },
  radius: { sm: 8, md: 12, lg: 12 },
  font: {
    largeTitle: { fontSize: 34, fontWeight: '700' as const },
    title: { fontSize: 28, fontWeight: '700' as const },
    heading: { fontSize: 20, fontWeight: '700' as const },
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
  /** Backdrop and text of exercise demos. The same in both appearances, because the images have this backdrop. */
  demoBackground: string;
  demoText: string;
  /** Muscle intensity, level 0 (not trained) to 4 (hardest). */
  heat: readonly [string, string, string, string, string];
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
    demoBackground: '#D5EFFA',
    demoText: '#4A5A63',
    heat: ['#2C2C2E', '#5C2B29', '#96302A', '#D03A31', '#FF5A4F'],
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
    demoBackground: '#D5EFFA',
    demoText: '#4A5A63',
    heat: ['#E5E5EA', '#FFD2CE', '#FF968E', '#F2483D', '#B80F12'],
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
