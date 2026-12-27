import { render, screen } from '@testing-library/react-native';
import { HeaderHeightContext } from 'expo-router/react-navigation';
import { Text } from 'react-native';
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
