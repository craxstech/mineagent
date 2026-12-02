import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { RajmaLogo } from '@/components/ui/RajmaLogo';
import { useTheme } from '@/hooks/useTheme';

/**
 * A lightweight pseudo-3D opening scene. The phone never needs a WebGL
 * context: layered perspective rings, an orbiting halo and a floating mark
 * give the bowl real depth while staying smooth on mid-range Android devices.
 */
export function IntroScene(): React.ReactElement {
  const { colors, fonts } = useTheme();
  const enter = useRef(new Animated.Value(0)).current;
  const float = useRef(new Animated.Value(0)).current;
  const orbit = useRef(new Animated.Value(0)).current;
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const entrance = Animated.spring(enter, {
      toValue: 1,
      useNativeDriver: true,
      damping: 15,
      stiffness: 95,
      mass: 0.9,
    });
    const hover = Animated.loop(
      Animated.sequence([
        Animated.timing(float, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(float, {
          toValue: 0,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    const rotation = Animated.loop(
      Animated.timing(orbit, {
        toValue: 1,
        duration: 12000,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, {
          toValue: 1,
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(shimmer, {
          toValue: 0,
          duration: 1600,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    );
    entrance.start();
    hover.start();
    rotation.start();
    pulse.start();
    return () => {
      entrance.stop();
      hover.stop();
      rotation.stop();
      pulse.stop();
    };
  }, [enter, float, orbit, shimmer]);

  const stageStyle = {
    opacity: enter,
    transform: [
      { perspective: 900 },
      { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [42, 0] }) },
      { scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.78, 1] }) },
      { rotateX: enter.interpolate({ inputRange: [0, 1], outputRange: ['22deg', '0deg'] }) },
      { rotateY: enter.interpolate({ inputRange: [0, 1], outputRange: ['-26deg', '0deg'] }) },
    ],
  };

  const logoFloat = {
    transform: [
      { perspective: 700 },
      { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [6, -7] }) },
      { rotateY: float.interpolate({ inputRange: [0, 1], outputRange: ['-7deg', '7deg'] }) },
    ],
  };

  const orbitStyle = {
    transform: [
      { perspective: 620 },
      { rotate: orbit.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) },
      { rotateX: '62deg' },
    ],
  };

  const glowStyle = {
    opacity: shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.7] }),
    transform: [
      { scale: shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.06] }) },
    ],
  };

  return (
    <View style={styles.stage}>
      <View style={[styles.floorGlow, { backgroundColor: colors.accentSoft }]} />

      <Animated.View style={[styles.orbit, orbitStyle]}>
        <View style={[styles.orbitRing, { borderColor: colors.primaryContainer }]} />
        <View style={[styles.orbitDot, styles.dotTop, { backgroundColor: colors.primary }]} />
        <View style={[styles.orbitDot, styles.dotRight, { backgroundColor: colors.tertiary }]} />
        <View style={[styles.orbitDot, styles.dotLeft, { backgroundColor: colors.secondary }]} />
      </Animated.View>

      <Animated.View style={[styles.floorRing, { borderColor: colors.outlineVariant }]} />
      <Animated.View
        style={[styles.floorRingInner, { borderColor: colors.border }]}
      />

      <Animated.View style={[styles.stageEnter, stageStyle]}>
        <Animated.View style={[styles.glow, glowStyle, { backgroundColor: colors.primaryContainer }]} />
        <Animated.View style={logoFloat}>
          <View style={[styles.logoFrame, { borderColor: colors.border, backgroundColor: colors.surface }]}>
            <RajmaLogo size={132} />
          </View>
        </Animated.View>
        <View style={[styles.shadow, { backgroundColor: colors.surfaceLowest }]} />
      </Animated.View>

      <Animated.View
        style={[
          styles.badge,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            opacity: enter,
            transform: [
              { translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) },
            ],
          },
        ]}
      >
        <View style={[styles.liveDot, { backgroundColor: colors.tertiary }]} />
        <Text style={[styles.badgeText, { color: colors.onMuted, fontFamily: fonts.monoMedium }]}>
          AGENT READY · LOCAL WORKSPACE
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    height: 292,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  stageEnter: { alignItems: 'center', justifyContent: 'center' },
  floorGlow: {
    position: 'absolute',
    width: 236,
    height: 236,
    borderRadius: 118,
    top: 54,
    opacity: 0.8,
  },
  floorRing: {
    position: 'absolute',
    width: 258,
    height: 258,
    borderRadius: 129,
    borderWidth: 1,
    top: 42,
    transform: [{ perspective: 640 }, { rotateX: '70deg' }],
  },
  floorRingInner: {
    position: 'absolute',
    width: 204,
    height: 204,
    borderRadius: 102,
    borderWidth: 1,
    top: 69,
    transform: [{ perspective: 640 }, { rotateX: '70deg' }],
  },
  orbit: {
    position: 'absolute',
    width: 214,
    height: 214,
    borderRadius: 107,
    alignItems: 'center',
    justifyContent: 'center',
    top: 62,
  },
  orbitRing: {
    position: 'absolute',
    width: 214,
    height: 214,
    borderRadius: 107,
    borderWidth: 1,
  },
  orbitDot: {
    position: 'absolute',
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  dotTop: { top: -4 },
  dotRight: { right: 4, top: 78 },
  dotLeft: { left: 8, top: 128 },
  glow: {
    position: 'absolute',
    width: 176,
    height: 176,
    borderRadius: 88,
  },
  logoFrame: {
    width: 152,
    height: 152,
    borderRadius: 40,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.28,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 16 },
    elevation: 12,
  },
  shadow: {
    width: 118,
    height: 16,
    borderRadius: 59,
    opacity: 0.28,
    marginTop: 18,
    transform: [{ scaleX: 1.1 }],
  },
  badge: {
    position: 'absolute',
    bottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  liveDot: { width: 5, height: 5, borderRadius: 3 },
  badgeText: { fontSize: 8, letterSpacing: 0.8 },
});
