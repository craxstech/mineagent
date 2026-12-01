import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  Bot,
  History,
  Puzzle,
  SlidersHorizontal,
  SquareTerminal,
  type LucideIcon,
} from 'lucide-react-native';
import { useTheme } from '@/hooks/useTheme';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';
import { fonts, radius } from '@/constants/theme';

interface TabDefinition {
  name: string;
  label: string;
  icon: LucideIcon;
  route: string;
}

export const TABS: TabDefinition[] = [
  { name: 'agent', label: 'Agent', icon: Bot, route: '/(tabs)/agent' },
  { name: 'sessions', label: 'Sessions', icon: History, route: '/(tabs)/sessions' },
  { name: 'workspace', label: 'Workspace', icon: SquareTerminal, route: '/(tabs)/workspace' },
  { name: 'skills', label: 'Skills', icon: Puzzle, route: '/(tabs)/skills' },
  { name: 'settings', label: 'Settings', icon: SlidersHorizontal, route: '/(tabs)/settings' },
];

export function TabBar(): React.ReactElement | null {
  const { colors } = useTheme();
  const router = useRouter();
  const segments = useSegments();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  const active = [...segments].reverse().find((segment) => TABS.some((tab) => tab.name === segment));

  if (keyboardVisible) return null;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.tabBar,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      ]}
    >
      {TABS.map((tab) => {
        const isActive = active === tab.name;
        const Icon = tab.icon;
        return (
          <Pressable
            key={tab.name}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: isActive }}
            onPress={() => {
              void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              router.replace(tab.route as never);
            }}
            style={styles.tab}
          >
            <View style={[styles.iconWrap, isActive ? { backgroundColor: colors.accentSoft } : null]}>
              <Icon
                color={isActive ? colors.primary : colors.outline}
                size={20}
                strokeWidth={isActive ? 2.3 : 1.9}
              />
            </View>
            <Text
              style={{
                color: isActive ? colors.primary : colors.outline,
                fontFamily: isActive ? fonts.semibold : fonts.medium,
                fontSize: 9.5,
              }}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    paddingTop: 7,
  },
  tab: { flex: 1, alignItems: 'center', gap: 3, minHeight: 48, justifyContent: 'center' },
  iconWrap: {
    width: 40,
    height: 28,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
