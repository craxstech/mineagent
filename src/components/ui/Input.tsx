import React from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius } from '@/constants/theme';

interface InputProps {
  label?: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoCorrect?: boolean;
  error?: string;
  hint?: string;
  right?: React.ReactNode;
  editable?: boolean;
  style?: StyleProp<ViewStyle>;
  inputStyle?: { minHeight?: number; maxHeight?: number };
  maxLength?: number;
}

export function Input({
  label,
  value,
  onChangeText,
  placeholder,
  secureTextEntry = false,
  multiline = false,
  keyboardType = 'default',
  autoCapitalize = 'none',
  autoCorrect = false,
  error,
  hint,
  right,
  editable = true,
  style,
  inputStyle,
  maxLength,
}: InputProps): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View style={[styles.wrapper, style]}>
      {label ? <Text style={[styles.label, { color: colors.onMuted }]}>{label}</Text> : null}
      <View
        style={[
          styles.field,
          {
            backgroundColor: colors.surfaceLow,
            borderColor: error ? colors.destructive : colors.border,
            minHeight: multiline ? 96 : 46,
          },
        ]}
      >
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.outline}
          secureTextEntry={secureTextEntry}
          multiline={multiline}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          editable={editable}
          maxLength={maxLength}
          style={[
            styles.input,
            {
              color: colors.onSurface,
              fontFamily: fonts.regular,
              textAlignVertical: multiline ? 'top' : 'center',
              ...(inputStyle ?? {}),
            },
          ]}
        />
        {right ? <View style={styles.right}>{right}</View> : null}
      </View>
      {error ? (
        <Text style={[styles.helper, { color: colors.destructive }]}>{error}</Text>
      ) : hint ? (
        <Text style={[styles.helper, { color: colors.outline }]}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 6 },
  label: { fontFamily: fonts.monoMedium, fontSize: 10, letterSpacing: 0.6, textTransform: 'uppercase' },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  input: { flex: 1, fontSize: 14, paddingVertical: 10 },
  right: { marginLeft: 8 },
  helper: { fontFamily: fonts.regular, fontSize: 11, lineHeight: 15 },
});
