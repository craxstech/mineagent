import React from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { Menu } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { useTheme } from '@/hooks/useTheme';
import { useUiStore } from '@/stores/uiStore';

interface MenuButtonProps {
  style?: StyleProp<ViewStyle>;
  size?: number;
}

export function MenuButton({ style, size = 20 }: MenuButtonProps): React.ReactElement {
  const { colors, radius } = useTheme();
  const openDrawer = useUiStore((state) => state.openDrawer);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Open navigation drawer"
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        openDrawer();
      }}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radius.sm,
          opacity: pressed ? 0.7 : 1,
        },
        style,
      ]}
    >
      <Menu color={colors.onSurface} size={size} strokeWidth={2.2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
