import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { fonts } from '@/constants/theme';

export type DotTone = 'success' | 'danger' | 'warning' | 'accent' | 'muted' | 'cyan';

interface StatusDotProps {
  tone?: DotTone;
  label?: string;
  size?: number;
}

export function StatusDot({ tone = 'success', label, size = 7 }: StatusDotProps): React.ReactElement {
  const { colors } = useTheme();
  const tones: Record<DotTone, string> = {
    success: colors.tertiary,
    danger: colors.destructive,
    warning: colors.warning,
    accent: colors.primary,
    muted: colors.outline,
    cyan: colors.secondary,
  };
  return (
    <View style={styles.row}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size,
          backgroundColor: tones[tone],
        }}
      />
      {label ? (
        <Text style={[styles.label, { color: tones[tone] }]}>{label}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  label: { fontFamily: fonts.monoMedium, fontSize: 10, letterSpacing: 0.4 },
});
