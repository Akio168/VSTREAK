import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useContext, useState, type ReactNode, type Ref } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { createStyles, theme } from '@/ui/theme';
import { useScreenEdges } from '@/ui/useScreenEdges';

type Props = {
  children: ReactNode;
  /** For a form: keeps the field being typed in above the keyboard. */
  keyboard?: boolean;
  /** Stays below the scrolling content. With `keyboard`, Android lifts it too; on iOS the keyboard covers it. */
  footer?: ReactNode;
  /** With `keyboard` and `footer`: keeps the footer above the keyboard on iOS too. */
  liftFooter?: boolean;
  /** Floats over the content at the bottom right. The content can be scrolled clear of it. */
  floating?: ReactNode;
  /** A tab's first screen, whose sections stand further apart. */
  home?: boolean;
  /** For a screen that knows better, such as one that hides the tab bar. */
  edges?: readonly Edge[];
  /** For a screen that scrolls itself. */
  scrollRef?: Ref<ScrollViewInstance>;
};

export function Screen({ children, keyboard = false, footer, liftFooter = false, floating, home = false, edges, scrollRef }: Props) {
  const styles = useStyles();
  const ownEdges = useScreenEdges();
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  // Android draws edge to edge, so its window no longer shrinks for the keyboard.
  const avoid = keyboard && (Platform.OS === 'android' || liftFooter);
  // Measured, because it grows with the text size.
  const [floatingHeight, setFloatingHeight] = useState(0);
  const content = (
    <ScrollView
      ref={scrollRef}
      testID="screen-scroll"
      contentContainerStyle={[
        styles.content,
        home && styles.home,
        floating ? { paddingBottom: floatingHeight + theme.spacing.md * 2 } : null,
      ]}
      keyboardShouldPersistTaps="handled"
      // For iOS, where the keyboard covers the screen. Android ignores it. Not on top of the avoiding view.
      automaticallyAdjustKeyboardInsets={keyboard && !avoid}
      keyboardDismissMode={keyboard ? 'on-drag' : 'none'}
    >
      {children}
    </ScrollView>
  );
  const body = (
    <>
      {content}
      {footer}
      {floating ? (
        <View
          testID="floating"
          // Only the button takes touches: the rest of the row lets them through to the page.
          pointerEvents="box-none"
          style={styles.floating}
          onLayout={(e) => setFloatingHeight(e.nativeEvent.layout.height)}
        >
          {floating}
        </View>
      ) : null}
    </>
  );
  return (
    <SafeAreaView style={styles.root} edges={edges ?? ownEdges}>
      {avoid ? (
        <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={styles.fill}>
          {body}
        </KeyboardAvoidingView>
      ) : (
        body
      )}
    </SafeAreaView>
  );
}

const useStyles = createStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  content: { paddingVertical: theme.spacing.md, paddingHorizontal: theme.spacing.gutter, gap: theme.spacing.md },
  home: { gap: theme.spacing.lg },
  floating: {
    position: 'absolute',
    left: theme.spacing.gutter,
    right: theme.spacing.gutter,
    bottom: theme.spacing.md,
    alignItems: 'flex-end',
  },
}));
