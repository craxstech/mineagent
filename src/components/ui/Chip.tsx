import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius } from '@/constants/theme';

export type ChipTone = 'default' | 'accent' | 'success' | 'danger' | 'warning' | 'cyan' | 'outline';

interface ChipProps {
  label: string;
  tone?: ChipTone;
  icon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  size?: 'sm' | 'md';
}

export function Chip({ label, tone = 'default', icon, style, size = 'sm' }: ChipProps): React.ReactElement {
  const { colors } = useTheme();
  const tones: Record<ChipTone, { background: string; border: string; text: string }> = {
    default: { background: colors.surfaceHigh, border: colors.border, text: colors.onMuted },
    accent: { background: colors.accentSoft, border: 'rgba(202,190,255,0.22)', text: colors.primary },
    success: { background: colors.greenSoft, border: 'rgba(75,225,119,0.22)', text: colors.tertiary },
    danger: { background: colors.redSoft, border: 'rgba(255,107,107,0.24)', text: colors.destructive },
    warning: { background: 'rgba(255,212,121,0.12)', border: 'rgba(255,212,121,0.22)', text: colors.warning },
    cyan: { background: colors.cyanSoft, border: 'rgba(71,252,225,0.22)', text: colors.secondary },
    outline: { background: 'transparent', border: colors.outlineVariant, text: colors.onMuted },
  };
  const palette = tones[tone];
  return (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: palette.background,
          borderColor: palette.border,
          paddingVertical: size === 'sm' ? 3 : 5,
          paddingHorizontal: size === 'sm' ? 8 : 10,
        },
        style,
      ]}
    >
      {icon}
      <Text
        style={{
          color: palette.text,
          fontFamily: fonts.medium,
          fontSize: size === 'sm' ? 10 : 12,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.full,
    borderWidth: 1,
    gap: 4,
    alignSelf: 'flex-start',
  },
});
