import { StyleSheet } from 'react-native';
import type { FontChoice } from '@/types';

let fontChoice: FontChoice = 'plex';
let textScale = 1;
let installed = false;

function systemFamily(font: string): string {
  if (font.includes('700Bold')) return 'sans-serif-black';
  if (font.includes('500Medium') || font.includes('600SemiBold')) return 'sans-serif-medium';
  return 'sans-serif';
}

function monoFamily(font: string): string {
  if (font.includes('700Bold') || font.includes('600SemiBold')) return 'JetBrainsMono_600SemiBold';
  if (font.includes('500Medium')) return 'JetBrainsMono_500Medium';
  return 'JetBrainsMono_400Regular';
}

function mapFontFamily(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const isPlex = value.startsWith('IBMPlexSans');
  const isMono = value.startsWith('JetBrainsMono');
  if (!isPlex && !isMono) return value;
  if (fontChoice === 'system' && isPlex) return systemFamily(value);
  if (fontChoice === 'mono') return isPlex ? monoFamily(value) : value;
  return value;
}

/**
 * Applies the user's text size and font choice to every style at render time.
 * RN's style preprocessors run for each committed style value, so screens do
 * not need to be rewritten to read the setting individually.
 */
export function installUiPreferences(): void {
  if (installed) return;
  installed = true;
  StyleSheet.setStyleAttributePreprocessor('fontFamily', mapFontFamily);
  StyleSheet.setStyleAttributePreprocessor('fontSize', (value: unknown) => {
    if (typeof value !== 'number' || value <= 0) return value;
    return Math.round(value * textScale * 10) / 10;
  });
  StyleSheet.setStyleAttributePreprocessor('lineHeight', (value: unknown) => {
    if (typeof value !== 'number' || value <= 0) return value;
    return Math.round(value * textScale * 10) / 10;
  });
}

export function setUiPreferences(nextFont: FontChoice, nextScale: number): void {
  fontChoice = nextFont;
  textScale = Math.min(1.4, Math.max(0.8, nextScale));
}
