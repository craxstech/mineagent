import { useSettingsStore } from '@/stores/settingsStore';
import {
  darkPalette,
  fonts,
  lightPalette,
  radius,
  spacing,
  typeScale,
  type Palette,
} from '@/constants/theme';

export interface Theme {
  mode: 'dark' | 'light';
  colors: Palette;
  spacing: typeof spacing;
  radius: typeof radius;
  fonts: typeof fonts;
  typeScale: typeof typeScale;
}

export function useTheme(): Theme {
  const mode = useSettingsStore((state) => state.settings.theme);
  return {
    mode,
    colors: mode === 'dark' ? darkPalette : lightPalette,
    spacing,
    radius,
    fonts,
    typeScale,
  };
}
