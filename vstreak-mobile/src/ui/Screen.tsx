import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useContext, type ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { createStyles, theme } from '@/ui/theme';

const ALL_EDGES: readonly Edge[] = ['top', 'right', 'bottom', 'left'];
const BELOW_HEADER_EDGES: readonly Edge[] = ['right', 'bottom', 'left'];

export function Screen({ children }: { children: ReactNode }) {
  const styles = useStyles();
  // A navigation header already covers the top inset. SafeAreaView measures insets on the window-sized
  // provider, not on itself, so it would add that inset a second time below the header.
  const underHeader = (useContext(HeaderHeightContext) ?? 0) > 0;
  return (
    <SafeAreaView style={styles.root} edges={underHeader ? BELOW_HEADER_EDGES : ALL_EDGES}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: theme.spacing.md, gap: theme.spacing.md },
}));
