import { Component, useEffect, useState, type ComponentType, type ReactElement, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { FlatBody, type BodyViewProps } from '@/ui/body/FlatBody';
import { createStyles } from '@/ui/theme';

/** The muscle map: a body that turns where the device can draw one, and the flat figures everywhere else. */
export function BodyMap(props: BodyViewProps): ReactElement {
  return Platform.OS === 'web' ? <FlatBody {...props} /> : <TurningBody {...props} />;
}

type Body3DType = (typeof import('@/ui/body/Body3D'))['Body3D'];

/** Room kept for the 3D body and its controls, so the page does not jump when it appears. */
const RESERVED_HEIGHT = 450;

function TurningBody(props: BodyViewProps): ReactElement {
  const styles = useStyles();
  // Leaving the screen can destroy the graphics context, so the 3D body lives only while the screen is in focus.
  const focused = useIsFocused();
  const [Body3D, setBody3D] = useState<Body3DType | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  const fail = (error: unknown) => {
    console.warn('The 3D body is not available, showing the flat map.', error);
    setFailed(true);
  };

  // Loaded here and not at the top of the file, so that `three` stays out of the app start.
  useEffect(() => {
    try {
      const loaded = (require('@/ui/body/Body3D') as typeof import('@/ui/body/Body3D')).Body3D;
      setBody3D(() => loaded);
    } catch (error) {
      fail(error);
    }
  }, []);

  useEffect(() => {
    if (!focused) setReady(false);
  }, [focused]);

  if (failed) return <FlatBody {...props} />;

  return (
    <View style={styles.map}>
      {Body3D && focused ? (
        // Hidden from screen readers until there is something to see.
        // Kept as a real view: if it were flattened away when the props below change, Android would move the 3D
        // view to a new parent and destroy its graphics context, again after every draw.
        <View
          collapsable={false}
          testID="body-3d-frame"
          accessibilityElementsHidden={!ready}
          importantForAccessibility={ready ? 'auto' : 'no-hide-descendants'}
        >
          <FailureBoundary onFail={fail}>
            <Body3D {...props} onLoading={() => setReady(false)} onReady={() => setReady(true)} onFail={fail} />
          </FailureBoundary>
        </View>
      ) : null}
      {ready && focused ? null : (
        // Lies over the 3D view, which has to be on screen to be given a context.
        <View style={[StyleSheet.absoluteFill, styles.cover]}>
          <FlatBody {...props} />
        </View>
      )}
    </View>
  );
}

/** Errors while the 3D body renders, such as a missing native view, also end at the flat map. */
class FailureBoundary extends Component<{ onFail: (error: unknown) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    this.props.onFail(error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const useStyles = createStyles(({ colors }) => ({
  map: { minHeight: RESERVED_HEIGHT },
  cover: { justifyContent: 'center', backgroundColor: colors.card },
}));
