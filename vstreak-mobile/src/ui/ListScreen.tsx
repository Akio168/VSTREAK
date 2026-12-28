import { useRef, useState, type ReactElement } from 'react';
import { FlatList, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { createStyles, theme } from '@/ui/theme';
import { useReduceMotion } from '@/ui/useReduceMotion';
import { useScreenEdges } from '@/ui/useScreenEdges';

type Props<T> = {
  data: readonly T[];
  keyExtractor: (item: T) => string;
  renderItem: (item: T, index: number) => ReactElement;
  /** An element, not a component, so a search field in it keeps its focus while typing. */
  header: ReactElement;
  /**
   * The search field and its filters, under the header. Pass `onFocus` to the field: it scrolls the field to
   * the top, so the results are above the keyboard. A function, not a component, for the same reason as above.
   */
  search?: (onFocus: () => void) => ReactElement;
  footer?: ReactElement;
  /** Stays below the list, such as the screen's main action. */
  pinned?: ReactElement;
  empty: ReactElement;
  /** Set on a screen with a native header, which already covers the top inset. */
  inStack?: boolean;
};

/** A screen that is one long list. Rows are not spaced apart, so they can draw one continuous card. */
export function ListScreen<T>({ data, keyExtractor, renderItem, header, search, footer, pinned, empty, inStack }: Props<T>) {
  const styles = useStyles();
  const edges = useScreenEdges(inStack);
  const reduceMotion = useReduceMotion();
  const list = useRef<FlatList<T>>(null);
  const [searchY, setSearchY] = useState(0);
  const [viewport, setViewport] = useState(0);
  // The content starts `md` down, and `sm` of it stays above the field.
  const searchOffset = searchY + theme.spacing.md - theme.spacing.sm;
  const scrollToSearch = () => list.current?.scrollToOffset({ offset: searchOffset, animated: reduceMotion === false });
  return (
    <SafeAreaView style={styles.root} edges={edges}>
      <FlatList
        ref={list}
        testID="list"
        // The tallest it has been, which is without the keyboard.
        onLayout={(e) => {
          const { height } = e.nativeEvent.layout;
          setViewport((tallest) => Math.max(tallest, height));
        }}
        data={data}
        keyExtractor={keyExtractor}
        renderItem={({ item, index }) => renderItem(item, index)}
        ListHeaderComponent={
          search ? (
            <View style={styles.headerStack}>
              {header}
              <View testID="search-area" onLayout={(e) => setSearchY(e.nativeEvent.layout.y)}>
                {search(scrollToSearch)}
              </View>
            </View>
          ) : (
            header
          )
        }
        ListHeaderComponentStyle={styles.header}
        ListFooterComponent={footer}
        ListFooterComponentStyle={styles.footer}
        ListEmptyComponent={empty}
        // Keeps room to stay scrolled to the field when a search leaves few rows.
        contentContainerStyle={[styles.content, search && { minHeight: searchOffset + viewport }]}
        // For iOS, where the keyboard covers the list. Android ignores it.
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      />
      {pinned ? <View style={styles.pinned}>{pinned}</View> : null}
    </SafeAreaView>
  );
}

const useStyles = createStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.background },
  content: { paddingVertical: theme.spacing.md, paddingHorizontal: theme.spacing.gutter },
  header: { marginBottom: theme.spacing.sm },
  headerStack: { gap: theme.spacing.sm },
  footer: { marginTop: theme.spacing.md },
  pinned: {
    paddingHorizontal: theme.spacing.gutter,
    paddingTop: theme.spacing.sm,
    paddingBottom: theme.spacing.md,
    gap: theme.spacing.xs,
  },
}));
