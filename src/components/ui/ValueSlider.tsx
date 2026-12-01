import React, { useRef, useState } from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/hooks/useTheme';
import { fonts, radius } from '@/constants/theme';
import { clamp } from '@/utils/format';

interface ValueSliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  formatValue?: (value: number) => string;
  label?: string;
  disabled?: boolean;
}

const THUMB_SIZE = 18;
const TRACK_HEIGHT = 4;

export function ValueSlider({
  value,
  min,
  max,
  step = 0.01,
  onChange,
  formatValue,
  label,
  disabled = false,
}: ValueSliderProps): React.ReactElement {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const propsRef = useRef({ min, max, step, onChange, disabled, width: 0, startX: 0 });
  propsRef.current = { ...propsRef.current, min, max, step, onChange, disabled, width };

  const updateFromLocalX = (localX: number): void => {
    const props = propsRef.current;
    if (props.disabled || props.width <= 0) return;
    const ratio = clamp(localX / props.width, 0, 1);
    const raw = props.min + ratio * (props.max - props.min);
    const stepped = Math.round(raw / props.step) * props.step;
    const decimals = Math.max(0, (String(props.step).split('.')[1] ?? '').length);
    props.onChange(Number(stepped.toFixed(Math.min(decimals + 2, 6))));
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !propsRef.current.disabled,
      onMoveShouldSetPanResponder: () => !propsRef.current.disabled,
      onPanResponderGrant: (event) => {
        propsRef.current.startX = event.nativeEvent.locationX;
        updateFromLocalX(event.nativeEvent.locationX);
      },
      onPanResponderMove: (_event, gesture) => {
        updateFromLocalX(propsRef.current.startX + gesture.dx);
      },
      onPanResponderTerminationRequest: () => false,
    }),
  ).current;

  const ratio = clamp((value - min) / (max - min || 1), 0, 1);
  const fillWidth = Math.max(0, ratio * width - THUMB_SIZE / 2);
  const thumbLeft = clamp(ratio * width - THUMB_SIZE / 2, 0, Math.max(0, width - THUMB_SIZE));

  return (
    <View style={styles.wrapper}>
      {label ? (
        <View style={styles.header}>
          <Text style={[styles.label, { color: colors.onMuted }]}>{label}</Text>
          <Text style={[styles.value, { color: colors.primary }]}>
            {formatValue ? formatValue(value) : String(value)}
          </Text>
        </View>
      ) : null}
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityValue={{ min, max, now: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'increment') {
            onChange(clamp(value + step, min, max));
          } else if (event.nativeEvent.actionName === 'decrement') {
            onChange(clamp(value - step, min, max));
          }
        }}
        onLayout={(event) => {
          const measured = event.nativeEvent.layout.width;
          setWidth(measured);
          propsRef.current.width = measured;
        }}
        style={[styles.trackArea, { opacity: disabled ? 0.5 : 1 }]}
        {...panResponder.panHandlers}
      >
        <View style={[styles.track, { backgroundColor: colors.surfaceHighest }]} />
        <View
          style={[
            styles.fill,
            { width: fillWidth, backgroundColor: colors.primaryContainer },
          ]}
        />
        <View
          style={[
            styles.thumb,
            {
              left: thumbLeft,
              backgroundColor: colors.primary,
              borderColor: colors.background,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { fontFamily: fonts.monoMedium, fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase' },
  value: { fontFamily: fonts.monoSemibold, fontSize: 13 },
  trackArea: {
    height: 34,
    justifyContent: 'center',
    borderRadius: radius.full,
  },
  track: { height: TRACK_HEIGHT, borderRadius: TRACK_HEIGHT, width: '100%' },
  fill: {
    position: 'absolute',
    height: TRACK_HEIGHT,
    borderRadius: TRACK_HEIGHT,
    left: THUMB_SIZE / 2,
  },
  thumb: {
    position: 'absolute',
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE,
    borderWidth: 3,
  },
});
