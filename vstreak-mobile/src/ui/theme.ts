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
  radius: { sm: 8, md: 14, lg: 22 },
  font: {
    title: { fontSize: 28, fontWeight: '700' as const },
    body: { fontSize: 16, fontWeight: '400' as const },
    label: { fontSize: 14, fontWeight: '600' as const },
    caption: { fontSize: 12, fontWeight: '400' as const },
  },
} as const;

export type Theme = typeof theme;
