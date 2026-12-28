import type { ReactNode } from 'react';
import { ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createStyles, theme } from '@/ui/theme';
import { useScreenEdges } from '@/ui/useScreenEdges';

export function Screen({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const edges = useScreenEdges();
  return (
    <SafeAreaView style={styles.root} edges={edges}>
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
