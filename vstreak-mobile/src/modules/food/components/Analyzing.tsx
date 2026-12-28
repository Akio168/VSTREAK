import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { PreparedPhoto } from '@/core/photos/preparePhoto';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';
import { useLargeText } from '@/ui/useLargeText';
import { useReduceMotion } from '@/ui/useReduceMotion';

const LONG_AFTER_MS = 12_000;
const BAND = 140;

// Only what the app knows: it is reading the photo, or it is waiting for the answer.
const STAGES = {
  preparing: { title: 'Preparing your photo', detail: 'Location data is removed before it is sent.', step: 1 },
  waiting: { title: 'Analyzing your meal', detail: 'You check the result before anything is saved.', step: 2 },
  long: { title: 'Still working', detail: 'This can take a minute. You can keep waiting or cancel.', step: 2 },
} as const;

/** 0 to 1 and back, over and over, while `active`. */
function useSwing(active: boolean, duration: number) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active) return;
    const to = (toValue: number) =>
      Animated.timing(value, { toValue, duration, easing: Easing.inOut(Easing.ease), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([to(1), to(0)]));
    loop.start();
    return () => loop.stop();
  }, [active, duration, value]);
  return value;
}

type Props = {
  photo: PreparedPhoto;
  /** The request is out. Before that the photo is being read. */
  sent: boolean;
  onCancel: () => void;
};

/** The photo being looked at, until the estimate is there. */
export function Analyzing({ photo, sent, onCancel }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const large = useLargeText();
  const { height: windowHeight } = useWindowDimensions();
  // Null until it is known, and then nothing moves yet.
  const moving = useReduceMotion() === false;
  const sweep = useSwing(moving, 2400);
  const breathe = useSwing(moving, 1200);
  const [long, setLong] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setLong(true), LONG_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);

  const stage = STAGES[long ? 'long' : sent ? 'waiting' : 'preparing'];

  useEffect(() => {
    // Android reads the live region instead.
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(stage.title);
  }, [stage.title]);

  // Shorter at large text, so that the text and Cancel stay in reach.
  const height = Math.min(large ? 300 : 480, windowHeight * (large ? 0.35 : 0.55));

  return (
    <Screen
      edges={['top', 'right', 'bottom', 'left']}
      footer={
        <View style={styles.footer}>
          <Button title="Cancel" variant="ghost" onPress={onCancel} />
        </View>
      }
    >
      <View style={[styles.photo, { height }]}>
        <Image source={{ uri: photo.uri }} contentFit="cover" accessible accessibilityLabel="Photo of the meal" style={styles.image} />
        <View style={styles.shade} />
        {moving ? (
          <Animated.View
            testID="sweep"
            style={[
              styles.band,
              { transform: [{ translateY: sweep.interpolate({ inputRange: [0, 1], outputRange: [-BAND / 2, height - BAND / 2] }) }] },
            ]}
          >
            <Svg width="100%" height={BAND}>
              <Defs>
                <LinearGradient id="sweep" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={colors.tintFill} stopOpacity="0" />
                  <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.85" />
                  <Stop offset="1" stopColor={colors.tintFill} stopOpacity="0" />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height={BAND} fill="url(#sweep)" />
            </Svg>
          </Animated.View>
        ) : null}
        <Animated.View
          style={[
            styles.corners,
            moving && {
              opacity: breathe.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1] }),
              transform: [{ scale: breathe.interpolate({ inputRange: [0, 1], outputRange: [1, 0.965] }) }],
            },
          ]}
        >
          <View style={[styles.corner, styles.topLeft]} />
          <View style={[styles.corner, styles.topRight]} />
          <View style={[styles.corner, styles.bottomLeft]} />
          <View style={[styles.corner, styles.bottomRight]} />
        </Animated.View>
      </View>
      <View accessibilityLiveRegion="polite" style={styles.text}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.steps}>
          {[1, 2].map((step) => (
            <View key={step} style={[styles.step, step <= stage.step && styles.stepDone]} />
          ))}
        </View>
        <Text variant="heading" style={styles.center}>
          {stage.title}
        </Text>
        <Text variant="footnote" tone="muted" style={styles.center}>
          {stage.detail}
        </Text>
      </View>
    </Screen>
  );
}

const CORNER = 36;

const useStyles = createStyles(({ colors }) => ({
  photo: { borderRadius: 24, overflow: 'hidden', backgroundColor: colors.fill },
  image: { width: '100%', height: '100%' },
  // The marks on the photo are light in both appearances.
  shade: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.22)' },
  band: { position: 'absolute', top: 0, left: 0, right: 0 },
  corners: { position: 'absolute', top: 18, right: 18, bottom: 18, left: 18 },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: '#FFFFFF' },
  topLeft: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 14 },
  topRight: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 14 },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 14 },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 14 },
  text: { gap: theme.spacing.sm, alignItems: 'center' },
  steps: { flexDirection: 'row', gap: 6 },
  step: { width: 28, height: 4, borderRadius: 2, backgroundColor: colors.fill },
  stepDone: { backgroundColor: colors.tintFill },
  center: { textAlign: 'center' },
  footer: { paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm },
}));
