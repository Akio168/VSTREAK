import { useEffect, useLayoutEffect, useState } from 'react';
import { Animated, View } from 'react-native';
import { levelOf, type Level } from '@/core/xp/levels';
import { Flame } from '@/ui/Flame';
import { Meter } from '@/ui/Meter';
import { Text } from '@/ui/Text';
import { createStyles, fonts, theme, useTheme } from '@/ui/theme';
import { useReduceMotion } from '@/ui/useReduceMotion';

const SIZE = 168;
// The old count stays this long under the newly lit flame.
const TURN_MS = 300;
const FADE_MS = 200;

type Props = {
  streak: number;
  xp: number;
  level: Level;
  fill: 'lit' | number;
  /** What today needs, or how it stands. */
  line: string;
  /** How far today is, for a screen reader. The flame shows it otherwise. */
  progress: string | null;
  /** The XP of the tick that has just won today. A new object for each win. */
  win: { gain: number } | null;
};

/** The level, and the flame that fills as today's tasks are ticked, with the streak under it. */
export function StreakFlame({ streak, xp, level, fill, line, progress, win }: Props) {
  const styles = useStyles();
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  // Unknown counts as reduced: nothing moves until it is known that it may.
  const moving = reduce === false;
  const [scale] = useState(() => new Animated.Value(1));
  const [opacity] = useState(() => new Animated.Value(1));
  const [turned, setTurned] = useState(false);

  useLayoutEffect(() => {
    if (!win) return;
    const animation = moving
      ? Animated.spring(scale, { toValue: 1, friction: 4, tension: 60, useNativeDriver: true })
      : Animated.timing(opacity, { toValue: 1, duration: FADE_MS, useNativeDriver: true });
    (moving ? scale : opacity).setValue(moving ? 0.6 : 0);
    animation.start();
    return () => {
      animation.stop();
      scale.setValue(1);
      opacity.setValue(1);
    };
  }, [win, moving, scale, opacity]);

  useEffect(() => {
    if (!win) return;
    const timer = setTimeout(() => setTurned(true), TURN_MS);
    return () => {
      clearTimeout(timer);
      setTurned(false);
    };
  }, [win]);

  const burst = !!win && moving;
  const next = level.next === null ? null : { at: level.next, name: levelOf(level.next).name };
  const count = (n: number) => n.toLocaleString('en-US');

  return (
    <View style={styles.block}>
      <View
        style={styles.level}
        accessible
        accessibilityLabel={`${level.name}, ${count(xp)} XP, ${next ? `${count(next.at - xp)} to the next level` : 'top level'}`}
      >
        <Text variant="footnote" style={styles.name}>
          {level.name}
        </Text>
        <View style={styles.meter}>
          <Meter fraction={next ? (xp - level.from) / (next.at - level.from) : 1} color={colors.text} height={8} />
        </View>
        <Text variant="footnote" tone="muted">
          {next ? `${count(next.at - xp)} XP to ${next.name}` : `${count(xp)} XP · Top level`}
        </Text>
      </View>
      <View style={styles.hero} accessible accessibilityLabel={[`${streak} day streak`, progress, line].filter(Boolean).join('. ')}>
        <Animated.View style={[styles.flame, { opacity, transform: [{ scale }] }]}>
          {burst ? (
            <>
              <View testID="burst" style={[styles.ring, styles.inner]} />
              <View style={[styles.ring, styles.outer]} />
            </>
          ) : null}
          <Flame fill={fill} size={SIZE} core={colors.background} />
        </Animated.View>
        <Text variant="display" style={styles.count} maxFontSizeMultiplier={1.35}>
          {burst && !turned ? streak - 1 : streak}
        </Text>
        <Text variant="headline">day streak</Text>
        {burst ? (
          <Text variant="heading" style={styles.center}>{`+${win.gain} XP`}</Text>
        ) : (
          <Text variant="subhead" tone="muted" style={styles.center}>
            {line}
          </Text>
        )}
      </View>
    </View>
  );
}

const ring = (size: number) => ({ width: size, height: size, borderRadius: size / 2, top: (SIZE - size) / 2 });

const useStyles = createStyles(({ colors }) => ({
  block: { gap: theme.spacing.sm },
  level: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: theme.spacing.xs, minHeight: 20 },
  name: { fontFamily: fonts.semibold },
  meter: { flex: 1, minWidth: 80 },
  hero: { alignItems: 'center', gap: 2 },
  flame: { alignSelf: 'stretch', height: SIZE, alignItems: 'center' },
  ring: { position: 'absolute', alignSelf: 'center', borderWidth: 3, borderColor: colors.streak },
  inner: { ...ring(SIZE * 1.1), opacity: 0.45 },
  outer: { ...ring(SIZE * 1.3), opacity: 0.15 },
  count: { fontVariant: ['tabular-nums'] },
  center: { textAlign: 'center', paddingHorizontal: theme.spacing.md },
}));
