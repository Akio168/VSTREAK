import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import { useContext } from 'react';
import type { Edge } from 'react-native-safe-area-context';

/**
 * The safe-area edges a screen still has to pad itself. A navigation header already covers the top
 * inset and a tab bar the bottom one. SafeAreaView measures insets on the window-sized provider, not on
 * itself, so keeping those edges would add the inset a second time.
 */
export function useScreenEdges(inStack = false): readonly Edge[] {
  const underHeader = (useContext(HeaderHeightContext) ?? 0) > 0;
  const overTabBar = (useContext(BottomTabBarHeightContext) ?? 0) > 0;
  const edges: Edge[] = ['right', 'left'];
  if (!inStack && !underHeader) edges.unshift('top');
  if (!overTabBar) edges.push('bottom');
  return edges;
}
