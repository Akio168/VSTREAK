import { fireEvent, render, screen } from '@testing-library/react-native';
import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import { StyleSheet, Text } from 'react-native';
import { Screen } from '@/ui/Screen';

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: (props: object) => <View testID="safe-area" {...props} /> };
});

const edges = () => screen.getByTestId('safe-area').props.edges;

test('keeps the top inset where there is no navigator', async () => {
  await render(
    <Screen>
      <Text>content</Text>
    </Screen>,
  );
  expect(edges()).toContain('top');
});

test.each([
  ['keeps', 0, true],
  ['drops', 56, false],
])('%s the top inset when the header height is %i', async (_, height, hasTop) => {
  await render(
    <HeaderHeightContext.Provider value={height}>
      <Screen>
        <Text>content</Text>
      </Screen>
    </HeaderHeightContext.Provider>,
  );
  expect(edges().includes('top')).toBe(hasTop);
  expect(edges()).toEqual(expect.arrayContaining(['right', 'bottom', 'left']));
});

test.each([
  ['keeps', 0, true],
  ['drops', 80, false],
])('%s the bottom inset when the tab bar height is %i', async (_, height, hasBottom) => {
  await render(
    <BottomTabBarHeightContext.Provider value={height}>
      <Screen>
        <Text>content</Text>
      </Screen>
    </BottomTabBarHeightContext.Provider>,
  );
  expect(edges().includes('bottom')).toBe(hasBottom);
  expect(edges()).toEqual(expect.arrayContaining(['top', 'right', 'left']));
});

test('keeps only the sides under a header and above a tab bar', async () => {
  await render(
    <BottomTabBarHeightContext.Provider value={80}>
      <HeaderHeightContext.Provider value={56}>
        <Screen>
          <Text>content</Text>
        </Screen>
      </HeaderHeightContext.Provider>
    </BottomTabBarHeightContext.Provider>,
  );
  expect(edges()).toEqual(['right', 'left']);
});

test('a form with a footer still scrolls the field being typed in above the keyboard', async () => {
  await render(
    <Screen keyboard footer={<Text>footer</Text>}>
      <Text>content</Text>
    </Screen>,
  );
  expect(screen.getByText('footer')).toBeTruthy();
  let node = screen.getByText('content').parent;
  while (node && node.props.automaticallyAdjustKeyboardInsets === undefined) node = node.parent;
  expect(node?.props.automaticallyAdjustKeyboardInsets).toBe(true);
});

test('a lifted footer does not inset the page a second time', async () => {
  await render(
    <Screen keyboard liftFooter footer={<Text>footer</Text>}>
      <Text>content</Text>
    </Screen>,
  );
  expect(screen.getByTestId('screen-scroll').props.automaticallyAdjustKeyboardInsets).toBe(false);
});

test('the page can be scrolled clear of a floating button, however tall it is', async () => {
  await render(
    <Screen floating={<Text>Log meal</Text>}>
      <Text>content</Text>
    </Screen>,
  );
  await fireEvent(screen.getByTestId('floating'), 'layout', { nativeEvent: { layout: { height: 90 } } });
  const padding = StyleSheet.flatten(screen.getByTestId('screen-scroll').props.contentContainerStyle).paddingBottom;
  // The button, the room under it and the same room over it.
  expect(padding).toBe(90 + 2 * 16);
});
