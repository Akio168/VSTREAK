import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useContext, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createStyles, theme } from '@/ui/theme';
import { useScreenEdges } from '@/ui/useScreenEdges';

type Props = {
  children: ReactNode;
  /** For a form: keeps the field being typed in above the keyboard. */
  keyboard?: boolean;
};

export function Screen({ children, keyboard = false }: Props) {
  const styles = useStyles();
  const edges = useScreenEdges();
  const headerHeight = useContext(HeaderHeightContext) ?? 0;
  const content = (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      // For iOS, where the keyboard covers the screen. Android ignores it.
      automaticallyAdjustKeyboardInsets={keyboard}
      keyboardDismissMode={keyboard ? 'on-drag' : 'none'}
    >
      {children}
    </ScrollView>
  );
  return (
    <SafeAreaView style={styles.root} edges={edges}>
      {/* Android draws edge to edge, so its window no longer shrinks for the keyboard. */}
      {keyboard && Platform.OS === 'android' ? (
        <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={headerHeight} style={styles.fill}>
          {content}
        </KeyboardAvoidingView>
      ) : (
        content
      )}
    </SafeAreaView>
  );
}

const useStyles = createStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.background },
  fill: { flex: 1 },
  content: { padding: theme.spacing.md, gap: theme.spacing.md },
}));
