import { act, screen } from '@testing-library/react-native';
import { router, Stack, Tabs } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { useEffect } from 'react';
import { Text } from 'react-native';
import { href } from '@/core/href';

// How the assistant leaves for a form: `dismissTo` with the tab's own screen under it.
let mounted = 0;
function TabsLayout() {
  useEffect(() => {
    mounted++;
    return () => void mounted--;
  }, []);
  return (
    <Tabs>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="tasks" />
      <Tabs.Screen name="money" />
    </Tabs>
  );
}
const stack = { unstable_settings: { anchor: 'index' }, default: () => <Stack /> };
const routes = {
  _layout: () => <Stack />,
  assistant: () => <Text>assistant</Text>,
  '(tabs)/_layout': TabsLayout,
  '(tabs)/index': () => null,
  '(tabs)/tasks/_layout': stack,
  '(tabs)/tasks/index': () => null,
  '(tabs)/tasks/add': () => null,
  '(tabs)/money/_layout': stack,
  '(tabs)/money/index': () => <Text>money home</Text>,
  '(tabs)/money/add': () => <Text>money form</Text>,
};

test.each(['/', '/money', '/tasks'])('opened from %s, the form opens over its tab and Cancel lands on it', async (from) => {
  await renderRouter(routes, { initialUrl: '/' });
  if (from !== '/') await act(async () => router.push(href(from)));
  await act(async () => router.push(href('/assistant')));
  await act(async () => router.dismissTo(href('/money/add'), { withAnchor: true }));
  expect(screen).toHavePathname('/money/add');
  expect(screen.queryByText('assistant')).toBeNull();
  expect(mounted).toBe(1);
  await act(async () => router.back());
  expect(screen).toHavePathname('/money');
});
