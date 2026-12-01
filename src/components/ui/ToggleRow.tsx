import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { fonts } from '@/constants/theme';

interface ToggleRowProps {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}

export function ToggleRow({
  label,
  description,
  value,
  onValueChange,
  disabled = false,
}: ToggleRowProps): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <View style={styles.textColumn}>
        <Text style={[styles.label, { color: colors.onSurface }]}>{label}</Text>
        {description ? (
          <Text style={[styles.description, { color: colors.onMuted }]}>{description}</Text>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: colors.surfaceHighest, true: colors.primaryContainer }}
        thumbColor={value ? colors.primary : colors.onMuted}
        ios_backgroundColor={colors.surfaceHighest}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    paddingVertical: 10,
  },
  textColumn: { flex: 1, gap: 3 },
  label: { fontFamily: fonts.medium, fontSize: 14 },
  description: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17 },
});
