import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useContext, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { createStyles, theme } from '@/ui/theme';
import { useScreenEdges } from '@/ui/useScreenEdges';

type Props = {
  children: ReactNode;
  /** For a form: keeps the field being typed in above the keyboard. */
  keyboard?: boolean;
  /** Stays below the scrolling content, and above the keyboard. */
  footer?: ReactNode;
  /** For a screen that knows better, such as one that hides the tab bar. */
  edges?: readonly Edge[];
};

export function Screen({ children, keyboard = false, footer, edges }: Props) {
  const styles = useStyles();
  const ownEdges = useScreenEdges();
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  const content = (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      // For iOS, where the keyboard covers the screen. Android ignores it. A footer has to move with the keyboard,
      // so there the whole screen is lifted instead.
      automaticallyAdjustKeyboardInsets={keyboard && !footer}
      keyboardDismissMode={keyboard ? 'on-drag' : 'none'}
    >
      {children}
    </ScrollView>
  );
  const body = (
    <>
      {content}
      {footer}
    </>
  );
  return (
    <SafeAreaView style={styles.root} edges={edges ?? ownEdges}>
      {/* Android draws edge to edge, so its window no longer shrinks for the keyboard. */}
      {keyboard && (Platform.OS === 'android' || footer) ? (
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
  content: { padding: theme.spacing.md, gap: theme.spacing.md },
}));
