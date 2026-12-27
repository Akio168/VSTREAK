import { useEffect, useRef, useState, type ReactElement } from 'react';
import { View } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import type { BodyViewProps } from '@/ui/body/FlatBody';
import { loadBodyModel } from '@/ui/body/loadBodyModel';
import { createBodyScene, type BodyScene } from '@/ui/body/scene';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { Text } from '@/ui/Text';
import { createStyles, theme, useTheme } from '@/ui/theme';
import { useReduceMotion } from '@/ui/useReduceMotion';

/** The height of the turning body, from the approved dashboard design. */
export const STAGE_HEIGHT = 380;

const RADIANS_PER_POINT = 0.012;
const TURN_MS = 420;

type Facing = 'front' | 'back';
const FACINGS: readonly { value: Facing; label: string }[] = [
  { value: 'front', label: 'Front' },
  { value: 'back', label: 'Back' },
];
const facingOf = (radians: number): Facing => (Math.cos(radians) < 0 ? 'back' : 'front');

type Props = BodyViewProps & {
  /** A new graphics context has nothing on it until `onReady`. */
  onLoading: () => void;
  onReady: () => void;
  onFail: (error: unknown) => void;
};

/**
 * True once the surface behind a context has been destroyed: every native call then returns nothing. Android can
 * do this while the model is still loading, and makes a new context afterwards.
 */
const isLost = (gl: ExpoWebGLRenderingContext) =>
  typeof gl.getShaderPrecisionFormat === 'function' &&
  gl.getShaderPrecisionFormat(gl.VERTEX_SHADER, gl.HIGH_FLOAT) === undefined;

/** The body as a model that turns. Every frame is drawn on demand: nothing runs while nothing changes. */
export function Body3D({ levels, selected, onSelect, summary, onLoading, onReady, onFail }: Props): ReactElement {
  const styles = useStyles();
  const appTheme = useTheme();
  const reduceMotion = useReduceMotion();
  const [width, setWidth] = useState(0);
  const [facing, setFacing] = useState<Facing>('front');

  const scene = useRef<BodyScene | null>(null);
  /** Goes up with every new context and on unmount, so that late work for an old one is dropped. */
  const generation = useRef(0);
  const drawFrame = useRef<number | null>(null);
  const turnFrame = useRef<number | null>(null);
  const dragFrom = useRef(0);
  const size = useRef({ width: 1, height: STAGE_HEIGHT });
  const latest = useRef({ appTheme, levels, selected });

  const stopTurn = () => {
    if (turnFrame.current !== null) cancelAnimationFrame(turnFrame.current);
    turnFrame.current = null;
  };

  const release = () => {
    generation.current += 1;
    stopTurn();
    if (drawFrame.current !== null) cancelAnimationFrame(drawFrame.current);
    drawFrame.current = null;
    const old = scene.current;
    scene.current = null;
    try {
      old?.dispose();
    } catch {
      // The context behind it may be gone already; there is nothing left to free then.
    }
  };

  /** Runs work on the scene. An error inside it happens outside React, so it is reported from here. */
  const withScene = (work: (view: BodyScene) => void) => {
    if (!scene.current) return;
    try {
      work(scene.current);
    } catch (error) {
      release();
      onFail(error);
    }
  };

  /** Draws once on the next frame, however often it is asked for. */
  const requestDraw = () => {
    if (drawFrame.current !== null) return;
    drawFrame.current = requestAnimationFrame(() => {
      drawFrame.current = null;
      withScene((view) => view.draw());
    });
  };

  const onContextCreate = async (gl: ExpoWebGLRenderingContext) => {
    let mine = generation.current;
    try {
      release();
      mine = generation.current;
      onLoading();
      setFacing('front');
      if (typeof WebGL2RenderingContext === 'undefined' || !(gl instanceof WebGL2RenderingContext)) {
        throw new Error('This device has no WebGL2');
      }
      const model = await loadBodyModel();
      if (mine !== generation.current || isLost(gl)) return;
      const built = await createBodyScene(gl, model, () => mine === generation.current);
      if (!built) return;
      scene.current = built;
      const now = latest.current;
      built.paint(now.appTheme, now.levels, now.selected);
      built.draw();
      built.pick(0.5, 0.5); // compiles the picking shader now, not at the first tap
      built.draw();
      onReady();
    } catch (error) {
      if (mine !== generation.current) return;
      release();
      // A lost context is not a device that cannot draw: the flat map stays until the next one.
      if (!isLost(gl)) onFail(error);
    }
  };

  useEffect(() => release, []);

  useEffect(() => {
    latest.current = { appTheme, levels, selected };
    withScene((view) => view.paint(appTheme, levels, selected));
    requestDraw();
  }, [appTheme, levels, selected]);

  const turnTo = (target: Facing) => {
    stopTurn();
    setFacing(target);
    const view = scene.current;
    if (!view) return;
    const from = view.rotation();
    const full = Math.PI * 2;
    // The shorter way round.
    const delta = (((((target === 'back' ? Math.PI : 0) - from) % full) + full * 1.5) % full) - Math.PI;
    // Instant until the setting is known, so nothing moves for someone who asked for no motion.
    const duration = reduceMotion === false ? TURN_MS : 0;
    const start = performance.now();
    const step = () => {
      const done = duration === 0 ? 1 : Math.min(1, (performance.now() - start) / duration);
      withScene((current) => {
        current.setRotation(from + delta * (1 - (1 - done) ** 3));
        current.draw();
      });
      turnFrame.current = done < 1 && scene.current ? requestAnimationFrame(step) : null;
    };
    turnFrame.current = requestAnimationFrame(step);
  };

  const pan = usePanGesture({
    runOnJS: true, // three does not work inside worklets
    // Only a sideways movement turns the body; a vertical one is left to the page, which scrolls.
    activeOffsetX: [-10, 10],
    failOffsetY: [-10, 10],
    onActivate: () => {
      stopTurn();
      dragFrom.current = scene.current?.rotation() ?? 0;
    },
    onUpdate: (event) => {
      withScene((view) => view.setRotation(dragFrom.current + event.translationX * RADIANS_PER_POINT));
      requestDraw();
    },
    onDeactivate: () => {
      if (scene.current) setFacing(facingOf(scene.current.rotation()));
    },
  });
  const tap = useTapGesture({
    runOnJS: true,
    maxDistance: 8,
    onDeactivate: (event) => {
      if (event.canceled) return;
      withScene((view) => {
        const group = view.pick(event.x / size.current.width, event.y / size.current.height);
        if (group) onSelect(group);
      });
    },
  });
  const gesture = useCompetingGestures(pan, tap);

  return (
    <View style={styles.body}>
      <GestureDetector gesture={gesture}>
        <View
          testID="body-stage"
          collapsable={false}
          accessible
          accessibilityRole="image"
          accessibilityLabel={summary}
          onLayout={(event) => {
            size.current = event.nativeEvent.layout;
            setWidth(Math.round(event.nativeEvent.layout.width));
          }}
          style={styles.stage}
        >
          {/* A context keeps the size it was made with, so a new width needs a new one. */}
          {width > 0 ? <GLView key={width} style={styles.gl} onContextCreate={onContextCreate} /> : null}
        </View>
      </GestureDetector>
      <SegmentedControl options={FACINGS} value={facing} onChange={turnTo} label="View" />
      <Text variant="caption" tone="muted" style={styles.hint}>
        Drag sideways to turn.
      </Text>
    </View>
  );
}

const useStyles = createStyles(() => ({
  body: { gap: theme.spacing.sm },
  stage: { height: STAGE_HEIGHT },
  gl: { flex: 1 },
  hint: { textAlign: 'center' },
}));
