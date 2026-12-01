import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';

interface TopBarProps {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onBack?: () => void;
  showBack?: boolean;
}

export function TopBar({ title, subtitle, right, onBack, showBack = true }: TopBarProps): React.ReactElement {
  const { colors } = useTheme();
  const router = useRouter();
  return (
    <View style={styles.row}>
      {showBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go back"
          onPress={() => {
            if (onBack) onBack();
            else if (router.canGoBack()) router.back();
            else router.replace('/(tabs)/agent');
          }}
          style={({ pressed }) => [
            styles.backButton,
            { backgroundColor: colors.surfaceHigh, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <ChevronLeft color={colors.onSurface} size={22} strokeWidth={2.2} />
        </Pressable>
      ) : null}
      <View style={styles.titleColumn}>
        <Text numberOfLines={1} style={[styles.title, { color: colors.onSurface }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text numberOfLines={1} style={[styles.subtitle, { color: colors.onMuted }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingBottom: spacing.md,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleColumn: { flex: 1, gap: 2 },
  title: { fontFamily: fonts.semibold, fontSize: 20, lineHeight: 26 },
  subtitle: { fontFamily: fonts.regular, fontSize: 12 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
