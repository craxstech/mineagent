import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius } from '@/constants/theme';

interface SegmentedProps<T extends string> {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  style,
  compact = false,
}: SegmentedProps<T>): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: colors.surfaceLow, borderColor: colors.border }, style]}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(option.value)}
            style={[
              styles.item,
              compact ? styles.itemCompact : null,
              { backgroundColor: active ? colors.primary : 'transparent' },
            ]}
          >
            <Text
              style={{
                color: active ? colors.onPrimary : colors.onMuted,
                fontFamily: active ? fonts.semibold : fonts.medium,
                fontSize: compact ? 11 : 12,
              }}
            >
              {option.label}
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
    borderRadius: radius.full,
    borderWidth: 1,
    padding: 3,
    alignSelf: 'flex-start',
  },
  item: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
    minWidth: 48,
    alignItems: 'center',
  },
  itemCompact: { paddingHorizontal: 10, paddingVertical: 5 },
});
