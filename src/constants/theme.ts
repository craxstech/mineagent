/**
 * Graphite & Ember design tokens.
 *
 * Warm graphite surfaces, ember-orange accents and a cream light theme.
 * Typography is IBM Plex Sans for UI text and JetBrains Mono for code.
 */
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
  background: '#101214',
  surfaceLowest: '#0C0E10',
  surfaceLow: '#16191C',
  surface: '#1C2024',
  surfaceHigh: '#24292D',
  surfaceHighest: '#2B3035',
  primary: '#D88B55',
  primaryContainer: '#B96F3F',
  onPrimary: '#1B120A',
  secondary: '#9DB4A6',
  tertiary: '#70B58A',
  error: '#D77A74',
  warning: '#E0B26A',
  destructive: '#D77A74',
  onSurface: '#E8E6DF',
  onMuted: '#A0A39F',
  outline: '#7A7D79',
  outlineVariant: '#2B3035',
  border: '#2B3035',
  overlay: 'rgba(6, 7, 8, 0.78)',
  accentSoft: 'rgba(216, 139, 85, 0.14)',
  cyanSoft: 'rgba(157, 180, 166, 0.12)',
  greenSoft: 'rgba(112, 181, 138, 0.14)',
  redSoft: 'rgba(215, 122, 116, 0.14)',
  diffAddBackground: 'rgba(112, 181, 138, 0.16)',
  diffDelBackground: 'rgba(215, 122, 116, 0.16)',
  diffAddText: '#8FD3A8',
  diffDelText: '#E39A95',
  codeBackground: '#0C0E10',
  terminalBackground: '#0A0C0E',
  tabBar: '#121518',
};

export const lightPalette: Palette = {
  background: '#F5F4F0',
  surfaceLowest: '#FFFFFF',
  surfaceLow: '#EFEDE7',
  surface: '#FFFFFF',
  surfaceHigh: '#E9E6DE',
  surfaceHighest: '#DDD9CF',
  primary: '#B96F3F',
  primaryContainer: '#D88B55',
  onPrimary: '#FFF9F2',
  secondary: '#4F6F5E',
  tertiary: '#2F7D52',
  error: '#B3261E',
  warning: '#8A5A00',
  destructive: '#B3261E',
  onSurface: '#222522',
  onMuted: '#5F625D',
  outline: '#8A8C86',
  outlineVariant: '#D3D0C7',
  border: '#DDD9CF',
  overlay: 'rgba(26, 24, 20, 0.42)',
  accentSoft: 'rgba(185, 111, 63, 0.10)',
  cyanSoft: 'rgba(79, 111, 94, 0.10)',
  greenSoft: 'rgba(47, 125, 82, 0.10)',
  redSoft: 'rgba(179, 38, 30, 0.10)',
  diffAddBackground: 'rgba(47, 125, 82, 0.14)',
  diffDelBackground: 'rgba(179, 38, 30, 0.12)',
  diffAddText: '#1F6B43',
  diffDelText: '#9B1C1C',
  codeBackground: '#FBFAF7',
  terminalBackground: '#14171A',
  tabBar: '#FFFFFF',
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
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  full: 999,
} as const;

export interface FontSet {
  regular: string;
  medium: string;
  semibold: string;
  bold: string;
  mono: string;
  monoMedium: string;
  monoSemibold: string;
}

export const fonts: FontSet = {
  regular: 'IBMPlexSans_400Regular',
  medium: 'IBMPlexSans_500Medium',
  semibold: 'IBMPlexSans_600SemiBold',
  bold: 'IBMPlexSans_700Bold',
  mono: 'JetBrainsMono_400Regular',
  monoMedium: 'JetBrainsMono_500Medium',
  monoSemibold: 'JetBrainsMono_600SemiBold',
};

export type FontChoice = 'plex' | 'system' | 'mono';
export type TextSizeChoice = 'small' | 'default' | 'large' | 'xlarge';

export const TEXT_SIZE_OPTIONS: Array<{ value: TextSizeChoice; label: string; scale: number }> = [
  { value: 'small', label: 'Small', scale: 0.9 },
  { value: 'default', label: 'Default', scale: 1 },
  { value: 'large', label: 'Large', scale: 1.12 },
  { value: 'xlarge', label: 'Extra large', scale: 1.24 },
];

export function textScaleFor(size: TextSizeChoice): number {
  return TEXT_SIZE_OPTIONS.find((option) => option.value === size)?.scale ?? 1;
}

export const FONT_OPTIONS: Array<{ value: FontChoice; label: string; description: string }> = [
  { value: 'plex', label: 'IBM Plex Sans', description: 'Warm, technical, designed for interfaces.' },
  { value: 'system', label: 'System', description: 'Use the device default sans-serif font.' },
  { value: 'mono', label: 'JetBrains Mono', description: 'Monospaced text for code-heavy reading.' },
];

export function fontsFor(choice: FontChoice): typeof fonts {
  if (choice === 'mono') {
    return {
      ...fonts,
      regular: fonts.mono,
      medium: fonts.monoMedium,
      semibold: fonts.monoSemibold,
      bold: fonts.monoSemibold,
    };
  }
  if (choice === 'system') {
    return {
      ...fonts,
      regular: 'sans-serif',
      medium: 'sans-serif-medium',
      semibold: 'sans-serif-medium',
      bold: 'sans-serif',
    };
  }
  return fonts;
}

interface TypeToken {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  fontWeight?: '400' | '500' | '600' | '700';
  letterSpacing?: number;
}

export const typeScale: Record<string, TypeToken> = {
  display: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 36, fontWeight: '700', letterSpacing: -0.6 },
  headlineLg: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 30, fontWeight: '600', letterSpacing: -0.3 },
  headlineMd: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26, fontWeight: '600' },
  headlineSm: { fontFamily: fonts.semibold, fontSize: 18, lineHeight: 24, fontWeight: '600' },
  bodyLg: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, fontWeight: '400' },
  bodyMd: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, fontWeight: '400' },
  bodySm: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, fontWeight: '400' },
  labelMd: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  labelSm: { fontFamily: fonts.monoMedium, fontSize: 11, lineHeight: 14, fontWeight: '600', letterSpacing: 0.4 },
  codeLg: { fontFamily: fonts.monoMedium, fontSize: 14, lineHeight: 21, fontWeight: '500' },
  codeMd: { fontFamily: fonts.mono, fontSize: 13, lineHeight: 20, fontWeight: '400' },
  codeSm: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 18, fontWeight: '400' },
};

export function scaleTypeScale(scale: number): Record<string, TypeToken> {
  if (scale === 1) return typeScale;
  return Object.fromEntries(
    Object.entries(typeScale).map(([key, token]) => [
      key,
      {
        ...token,
        fontSize: Math.round(token.fontSize * scale * 10) / 10,
        lineHeight: Math.round(token.lineHeight * scale * 10) / 10,
      },
    ]),
  );
}
