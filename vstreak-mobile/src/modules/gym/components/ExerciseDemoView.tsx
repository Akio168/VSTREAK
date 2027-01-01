import { useCallback, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import type { ExerciseDemo } from '@/modules/gym/demos/demo';
import { Text } from '@/ui/Text';
import { createStyles, fonts } from '@/ui/theme';
import { useReduceMotion } from '@/ui/useReduceMotion';

const CYCLE_MS = 2400;

/** Start and peak positions, cross-faded in a loop. With reduce motion on, a button switches between them instead. */
export function ExerciseDemoView({ name, demo }: { name: string; demo: ExerciseDemo | null }) {
  const styles = useStyles();
  const reduceMotion = useReduceMotion();
  const [paused, setPaused] = useState(false);
  const [showPeak, setShowPeak] = useState(false);
  const [{ phase, fade }] = useState(() => {
    const value = new Animated.Value(0);
    // Built once: a new interpolation on every render could flash when Pause is pressed.
    return { phase: value, fade: value.interpolate({ inputRange: [0, 0.35, 0.5, 0.85, 1], outputRange: [0, 0, 1, 1, 0] }) };
  });
  const stoppedAt = useRef(0);
  const running = demo !== null && !paused && reduceMotion === false;

  useFocusEffect(
    useCallback(() => {
      if (!running) return;
      const loop = Animated.loop(
        Animated.timing(phase, { toValue: 1, duration: CYCLE_MS, easing: Easing.linear, useNativeDriver: true }),
      );
      if (stoppedAt.current === 0) {
        loop.start();
      } else {
        // Finish the interrupted cycle first, so resuming never jumps.
        Animated.timing(phase, {
          toValue: 1,
          duration: (1 - stoppedAt.current) * CYCLE_MS,
          easing: Easing.linear,
          useNativeDriver: true,
        }).start(({ finished }) => {
          if (!finished) return;
          phase.setValue(0);
          loop.start();
        });
      }
      return () => {
        loop.stop();
        phase.stopAnimation((value) => {
          stoppedAt.current = value % 1;
        });
      };
    }, [running, phase]),
  );

  if (demo === null) {
    return (
      <View style={[styles.frame, styles.empty]}>
        <Text style={styles.emptyText}>No demo yet</Text>
      </View>
    );
  }

  const opacity = reduceMotion ? (showPeak ? 1 : 0) : fade;
  const label = reduceMotion ? (showPeak ? 'Show start' : 'Show peak') : paused ? 'Play' : 'Pause';

  return (
    <View style={styles.frame}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${name}, start and peak positions`}
        style={StyleSheet.absoluteFill}
      >
        <Image source={demo.start} contentFit="contain" style={StyleSheet.absoluteFill} />
        <Animated.View testID="demo-peak" style={[StyleSheet.absoluteFill, { opacity }]}>
          <Image source={demo.peak} contentFit="contain" style={StyleSheet.absoluteFill} />
        </Animated.View>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => (reduceMotion ? setShowPeak((v) => !v) : setPaused((v) => !v))}
        style={({ pressed }) => [styles.control, pressed && styles.pressed]}
      >
        <Text variant="footnote" style={styles.controlText}>
          {label}
        </Text>
      </Pressable>
    </View>
  );
}

const useStyles = createStyles(({ colors }) => ({
  frame: { width: '100%', aspectRatio: 1, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.demoBackground },
  empty: { alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: colors.demoText },
  control: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    minHeight: 44,
    minWidth: 72,
    paddingHorizontal: 14,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.62)',
  },
  controlText: { color: '#FFFFFF', fontFamily: fonts.semibold },
  pressed: { opacity: 0.6 },
}));
