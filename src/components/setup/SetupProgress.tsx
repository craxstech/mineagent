import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius } from '@/constants/theme';

const STEPS = ['Provider', 'Credentials', 'Model Select'];

interface SetupProgressProps {
  current: 1 | 2 | 3;
}

export function SetupProgress({ current }: SetupProgressProps): React.ReactElement {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      {STEPS.map((label, index) => {
        const step = (index + 1) as 1 | 2 | 3;
        const done = step < current;
        const active = step === current;
        return (
          <React.Fragment key={label}>
            <View style={styles.step}>
              <View
                style={[
                  styles.circle,
                  {
                    backgroundColor: done
                      ? colors.greenSoft
                      : active
                        ? colors.primary
                        : colors.surfaceHigh,
                    borderColor: done ? colors.tertiary : active ? colors.primary : colors.border,
                  },
                ]}
              >
                {done ? (
                  <Check color={colors.tertiary} size={12} strokeWidth={3} />
                ) : (
                  <Text
                    style={[
                      styles.number,
                      { color: active ? colors.onPrimary : colors.outline },
                    ]}
                  >
                    {step}
                  </Text>
                )}
              </View>
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  {
                    color: done ? colors.tertiary : active ? colors.onSurface : colors.outline,
                    fontFamily: active ? fonts.semibold : fonts.medium,
                  },
                ]}
              >
                {label}
              </Text>
            </View>
            {index < STEPS.length - 1 ? (
              <View
                style={[
                  styles.line,
                  { backgroundColor: step < current ? colors.tertiary : colors.outlineVariant },
                ]}
              />
            ) : null}
          </React.Fragment>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  step: { alignItems: 'center', gap: 4, minWidth: 62 },
  circle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  number: { fontFamily: fonts.monoSemibold, fontSize: 10 },
  label: { fontSize: 9.5, letterSpacing: 0.1 },
  line: { height: 1, flex: 1, marginBottom: 16, marginHorizontal: 2 },
});
