import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Boxes,
  CircuitBoard,
  Cloud,
  Cpu,
  Flame,
  HardDrive,
  Layers,
  Server,
  Waypoints,
  Zap,
  type LucideIcon,
} from 'lucide-react-native';
import type { ProviderId } from '@/types';
import { useTheme } from '@/hooks/useTheme';
import { radius } from '@/constants/theme';

const ICONS: Record<ProviderId, LucideIcon> = {
  nvidia: CircuitBoard,
  openai: Cpu,
  openrouter: Waypoints,
  groq: Zap,
  together: Boxes,
  fireworks: Flame,
  ollama: HardDrive,
  custom: Server,
};

const ACCENTS: Record<ProviderId, 'primary' | 'secondary' | 'tertiary' | 'warning'> = {
  nvidia: 'tertiary',
  openai: 'primary',
  openrouter: 'secondary',
  groq: 'warning',
  together: 'primary',
  fireworks: 'warning',
  ollama: 'secondary',
  custom: 'primary',
};

export function ProviderGlyph({
  id,
  size = 20,
  boxed = true,
  boxSize = 40,
}: {
  id: ProviderId;
  size?: number;
  boxed?: boolean;
  boxSize?: number;
}): React.ReactElement {
  const { colors } = useTheme();
  const Icon = ICONS[id] ?? Cloud;
  const accent = ACCENTS[id] ?? 'primary';
  const color =
    accent === 'secondary'
      ? colors.secondary
      : accent === 'tertiary'
        ? colors.tertiary
        : accent === 'warning'
          ? colors.warning
          : colors.primary;
  const background =
    accent === 'secondary'
      ? colors.cyanSoft
      : accent === 'tertiary'
        ? colors.greenSoft
        : accent === 'warning'
          ? 'rgba(255,212,121,0.12)'
          : colors.accentSoft;

  if (!boxed) return <Icon color={color} size={size} />;
  return (
    <View
      style={[
        styles.box,
        { width: boxSize, height: boxSize, borderRadius: radius.sm, backgroundColor: background },
      ]}
    >
      <Icon color={color} size={size} strokeWidth={2} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
});
