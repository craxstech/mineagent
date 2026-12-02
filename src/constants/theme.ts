export interface Palette {
  background: string;
  surfaceLowest: string;
  surfaceLow: string;
  surface: string;
  surfaceHigh: string;
  surfaceHighest: string;
  primary: string;
  primaryContainer: string;
  onPrimary: string;
  secondary: string;
  tertiary: string;
  error: string;
  warning: string;
  destructive: string;
  onSurface: string;
  onMuted: string;
  outline: string;
  outlineVariant: string;
  border: string;
  overlay: string;
  accentSoft: string;
  cyanSoft: string;
  greenSoft: string;
  redSoft: string;
  diffAddBackground: string;
  diffDelBackground: string;
  diffAddText: string;
  diffDelText: string;
  codeBackground: string;
  terminalBackground: string;
  tabBar: string;
}

export const darkPalette: Palette = {
  background: '#101418',
  surfaceLowest: '#0b0e13',
  surfaceLow: '#191c21',
  surface: '#1d2025',
  surfaceHigh: '#272a2f',
  surfaceHighest: '#32353a',
  primary: '#cabeff',
  primaryContainer: '#947dff',
  onPrimary: '#1c0062',
  secondary: '#47fce1',
  tertiary: '#4be177',
  error: '#ffb4ab',
  warning: '#ffd479',
  destructive: '#ff6b6b',
  onSurface: '#e1e2e9',
  onMuted: '#c9c4d8',
  outline: '#938ea1',
  outlineVariant: '#484555',
  border: '#2b2e35',
  overlay: 'rgba(4, 6, 9, 0.72)',
  accentSoft: 'rgba(202, 190, 255, 0.12)',
  cyanSoft: 'rgba(71, 252, 225, 0.12)',
  greenSoft: 'rgba(75, 225, 119, 0.12)',
  redSoft: 'rgba(255, 107, 107, 0.14)',
  diffAddBackground: 'rgba(38, 166, 91, 0.22)',
  diffDelBackground: 'rgba(190, 42, 42, 0.22)',
  diffAddText: '#7af0a4',
  diffDelText: '#ff9b9b',
  codeBackground: '#0b0e13',
  terminalBackground: '#07090c',
  tabBar: '#0c1015',
};

export const lightPalette: Palette = {
  background: '#f6f6fb',
  surfaceLowest: '#ffffff',
  surfaceLow: '#f1f1f8',
  surface: '#e9e9f2',
  surfaceHigh: '#dedeea',
  surfaceHighest: '#d1d1e0',
  primary: '#5b3cc4',
  primaryContainer: '#cabeff',
  onPrimary: '#ffffff',
  secondary: '#007a6e',
  tertiary: '#157a3d',
  error: '#b3261e',
  warning: '#8a5a00',
  destructive: '#b3261e',
  onSurface: '#16161d',
  onMuted: '#55556a',
  outline: '#73737f',
  outlineVariant: '#c8c8d4',
  border: '#dcdce8',
  overlay: 'rgba(20, 20, 32, 0.4)',
  accentSoft: 'rgba(91, 60, 196, 0.10)',
  cyanSoft: 'rgba(0, 122, 110, 0.10)',
  greenSoft: 'rgba(21, 122, 61, 0.10)',
  redSoft: 'rgba(179, 38, 30, 0.10)',
  diffAddBackground: 'rgba(38, 166, 91, 0.16)',
  diffDelBackground: 'rgba(190, 42, 42, 0.14)',
  diffAddText: '#0f6b34',
  diffDelText: '#9b1c1c',
  codeBackground: '#ffffff',
  terminalBackground: '#12151c',
  tabBar: '#ffffff',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 999,
} as const;

export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoMedium: 'JetBrainsMono_500Medium',
  monoSemibold: 'JetBrainsMono_600SemiBold',
} as const;

interface TypeToken {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  fontWeight?: '400' | '500' | '600' | '700';
  letterSpacing?: number;
}

export const typeScale: Record<string, TypeToken> = {
  display: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, fontWeight: '700' },
  headlineLg: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 30, fontWeight: '600' },
  headlineMd: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, fontWeight: '600' },
  headlineSm: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, fontWeight: '600' },
  bodyLg: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, fontWeight: '400' },
  bodyMd: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, fontWeight: '400' },
  bodySm: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 16, fontWeight: '400' },
  labelMd: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, fontWeight: '600' },
  labelSm: { fontFamily: fonts.monoMedium, fontSize: 10, lineHeight: 13, fontWeight: '600' },
  codeLg: { fontFamily: fonts.monoMedium, fontSize: 14, lineHeight: 20, fontWeight: '500' },
  codeMd: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 18, fontWeight: '400' },
  codeSm: { fontFamily: fonts.mono, fontSize: 11, lineHeight: 15, fontWeight: '400' },
};
