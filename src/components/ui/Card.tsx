import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius, spacing } from '@/constants/theme';

interface CardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  padded?: boolean;
  elevated?: boolean;
  bordered?: boolean;
}

export function Card({ children, style, padded = true, elevated = false, bordered = true }: CardProps): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: elevated ? colors.surfaceHigh : colors.surface,
          borderColor: bordered ? colors.border : 'transparent',
          padding: padded ? spacing.lg : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

interface SectionHeaderProps {
  title: string;
  action?: string;
  onActionPress?: () => void;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export function SectionHeader({ title, action, onActionPress, right, style }: SectionHeaderProps): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View style={[styles.sectionHeader, style]}>
      <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>{title}</Text>
      {right}
      {action ? (
        <Text
          accessibilityRole="button"
          onPress={onActionPress}
          style={[styles.sectionAction, { color: colors.primary }]}
        >
          {action}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  sectionTitle: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    flexShrink: 1,
  },
  sectionAction: {
    fontFamily: fonts.semibold,
    fontSize: 12,
  },
});
