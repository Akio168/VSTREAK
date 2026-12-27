import type { ReactElement } from 'react';
import { FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createStyles, theme } from '@/ui/theme';
import { useScreenEdges } from '@/ui/useScreenEdges';

type Props<T> = {
  data: readonly T[];
  keyExtractor: (item: T) => string;
  renderItem: (item: T, index: number) => ReactElement;
  /** An element, not a component, so a search field in it keeps its focus while typing. */
  header: ReactElement;
  footer?: ReactElement;
  empty: ReactElement;
  /** Set on a screen with a native header, which already covers the top inset. */
  inStack?: boolean;
};

/** A screen that is one long list. Rows are not spaced apart, so they can draw one continuous card. */
export function ListScreen<T>({ data, keyExtractor, renderItem, header, footer, empty, inStack }: Props<T>) {
  const styles = useStyles();
  const edges = useScreenEdges(inStack);
  return (
    <SafeAreaView style={styles.root} edges={edges}>
      <FlatList
        data={data}
        keyExtractor={keyExtractor}
        renderItem={({ item, index }) => renderItem(item, index)}
        ListHeaderComponent={header}
        ListHeaderComponentStyle={styles.header}
        ListFooterComponent={footer}
        ListFooterComponentStyle={styles.footer}
        ListEmptyComponent={empty}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      />
    </SafeAreaView>
  );
}

const useStyles = createStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: theme.spacing.md },
  header: { marginBottom: theme.spacing.sm },
  footer: { marginTop: theme.spacing.md },
}));
