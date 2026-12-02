import { useSettingsStore } from '@/stores/settingsStore';
import {
  darkPalette,
  fontsFor,
  lightPalette,
  radius,
  scaleTypeScale,
  spacing,
  textScaleFor,
  typeScale,
  type Palette,
} from '@/constants/theme';

export interface Theme {
  mode: 'dark' | 'light';
  colors: Palette;
  spacing: typeof spacing;
  radius: typeof radius;
  fonts: ReturnType<typeof fontsFor>;
  typeScale: ReturnType<typeof scaleTypeScale>;
  textScale: number;
}

export function useTheme(): Theme {
  const mode = useSettingsStore((state) => state.settings.theme);
  const fontChoice = useSettingsStore((state) => state.settings.fontChoice);
  const textSize = useSettingsStore((state) => state.settings.textSize);
  const textScale = textScaleFor(textSize);
  return {
    mode,
    colors: mode === 'dark' ? darkPalette : lightPalette,
    spacing,
    radius,
    fonts: fontsFor(fontChoice),
    typeScale: textScale === 1 ? typeScale : scaleTypeScale(textScale),
    textScale,
  };
}
