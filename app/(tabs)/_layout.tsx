import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Slot } from 'expo-router';
import { Sidebar } from '@/components/common/Sidebar';
import { useTheme } from '@/hooks/useTheme';

export default function TabsLayout(): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <Slot />
      <Sidebar />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
