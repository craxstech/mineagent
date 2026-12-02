import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter, useSegments } from 'expo-router';
import * as Haptics from 'expo-haptics';
import {
  Bot,
  History,
  Puzzle,
  SquareTerminal,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react-native';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius } from '@/constants/theme';
import { useKeyboardVisible } from '@/hooks/useKeyboardVisible';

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

export function Sidebar(): React.ReactElement | null {
  const { colors } = useTheme();
  const router = useRouter();
  const segments = useSegments();
  const keyboardVisible = useKeyboardVisible();
  const active = [...segments].reverse().find((segment) => TABS.some((tab) => tab.name === segment));

  if (keyboardVisible) return null;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.surface,
          borderRightWidth: 1,
          borderRightColor: colors.border,
        },
      ]}
    >
      <View style={styles.logo}>
        <Text style={[styles.title, { color: colors.primary }]}>Rajma Chawal</Text>
        <Text style={[styles.subtitle, { color: colors.outline }]}>AI Assistant</Text>
      </View>

      <View style={styles.tabs}>
        {TABS.map((tab) => {
          const isActive = active === tab.name;
          const Icon = tab.icon;
          return (
            <Pressable
              key={tab.name}
              accessibilityRole="button"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: isActive }}
              onPress={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.replace(tab.route as never);
              }}
              style={[styles.tab, isActive && { backgroundColor: colors.surfaceLow, borderRadius: radius.sm, padding: 4 }]}
            >
              <Icon
                color={isActive ? colors.primary : colors.outline}
                size={20}
                strokeWidth={isActive ? 2.3 : 1.9}
              />
              <Text
                style={[
                  styles.tabLabel,
                  { color: isActive ? colors.primary : colors.outline },
                  isActive && styles.tabLabelActive,
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: 72,
    borderRightWidth: 1,
    paddingTop: 16,
    alignItems: 'center',
  },
  logo: {
    alignItems: 'center',
    gap: 4,
    marginBottom: 24,
  },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 9,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 7,
    textAlign: 'center',
  },
  tabs: {
    gap: 18,
  },
  tab: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 8,
  },
  tabLabel: {
    fontFamily: fonts.medium,
    fontSize: 8,
    textAlign: 'center',
  },
  tabLabelActive: {
    fontFamily: fonts.semibold,
  },
});